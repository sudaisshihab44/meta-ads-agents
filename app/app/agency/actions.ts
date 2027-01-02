"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth/session";
import { clearChat, keepExchange, settleHandoff } from "@/lib/agents/chats";
import { setCapability } from "@/lib/agents/store";
import { disconnect, linkAccount, syncClient } from "@/lib/meta/store";
import { ECONOMICS_FIELDS, parseEconomics, type EconomicsText } from "@/lib/profit/parse";
import { getBusiness, saveEconomics, switchBusiness } from "@/lib/profit/store";
import { cancelInvite, changeRole, createInvite, removePerson } from "@/lib/team/store";
import { addClient, addCompetitor, addPastedAds, deleteClient, deleteCompetitor, removeAd, renameClient, updateCompetitor } from "@/lib/research/manage";

// Every action checks the session itself: a form action can be called without opening its page.
export interface FormState { status: "idle" | "ok" | "error"; message: string; values: Record<string, string> }

const SIGNED_OUT = "You are signed out. Open the sign-in page, then try again.";
const FAILED = "Something went wrong and nothing was saved. Try again.";

type Outcome = { ok: true; message: string; values?: Record<string, string> } | { ok: false; message: string };

async function run(form: FormData, fields: string[], work: (userId: string, v: Record<string, string>) => Promise<Outcome>): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const field of fields) {
    const value = form.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  let outcome: Outcome;
  try {
    const userId = await currentUserId();
    outcome = userId ? await work(userId, values) : { ok: false, message: SIGNED_OUT };
  } catch (error) {
    console.error("agency form failed:", error instanceof Error ? error.message : error);
    outcome = { ok: false, message: FAILED };
  }
  if (!outcome.ok) return { status: "error", message: outcome.message, values }; // keep what was typed
  refresh();
  return { status: "ok", message: outcome.message, values: outcome.values ?? {} };
}

export async function addBusinessAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["name"], async (userId, v) => {
    const r = await addClient(userId, { name: v.name });
    return r.ok ? { ok: true, message: `Saved.` } : r;
  });
}

export async function renameBusinessAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["clientId", "name"], async (userId, v) => {
    const r = await renameClient(userId, { clientId: v.clientId, name: v.name });
    return r.ok ? { ok: true, message: "Name saved." } : r;
  });
}

export async function switchBusinessAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["clientId"], async (userId, v) => {
    const r = await switchBusiness(userId, v.clientId);
    return r.ok ? { ok: true, message: "" } : r;
  });
}

// The link's secret part goes back to the owner once. Only its fingerprint is saved.
export async function inviteAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["email", "role"], async (userId, v) => {
    const r = await createInvite(userId, { email: v.email, role: v.role });
    return r.ok ? { ok: true, message: "", values: { token: r.token, email: r.email } } : r;
  });
}

export async function cancelInviteAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["inviteId"], async (userId, v) => {
    const r = await cancelInvite(userId, v.inviteId);
    return r.ok ? { ok: true, message: "" } : r;
  });
}

export async function changeRoleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["personId", "role"], async (userId, v) => {
    const r = await changeRole(userId, v.personId, v.role);
    return r.ok ? { ok: true, message: "Saved." } : r;
  });
}

export async function removePersonAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["personId"], async (userId, v) => {
    const r = await removePerson(userId, v.personId);
    return r.ok ? { ok: true, message: "" } : r;
  });
}

export async function updateCompetitorAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["competitorId", "name", "page", "country"], async (userId, v) => {
    const r = await updateCompetitor(userId, { competitorId: v.competitorId, name: v.name, page: v.page, country: v.country });
    return r.ok ? { ok: true, message: "Changes saved." } : r;
  });
}

export async function deleteCompetitorAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await run(form, ["id", "typedName"], async (userId, v) => {
    const r = await deleteCompetitor(userId, { competitorId: v.id, typedName: v.typedName });
    return r.ok ? { ok: true, message: "Deleted." } : r;
  });
  if (state.status === "ok") redirect("/agency/research?result=deleted");
  return state;
}

export async function deleteBusinessAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await run(form, ["id", "typedName"], async (userId, v) => {
    const r = await deleteClient(userId, { clientId: v.id, typedName: v.typedName });
    return r.ok ? { ok: true, message: "Deleted." } : r;
  });
  if (state.status === "ok") redirect("/agency/business?result=deleted"); // the page it was on is gone
  return state;
}

export async function addCompetitorAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["name", "page", "country"], async (userId, v) => {
    const business = await getBusiness(userId);
    if (!business) return { ok: false, message: "Add your business first." };
    const r = await addCompetitor(userId, { clientId: business.id, name: v.name, page: v.page, country: v.country });
    return r.ok ? { ok: true, message: `Added ${v.name.trim()}. Click the name in the list above to paste their ads.` } : r;
  });
}

export async function addAdsAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["competitorId", "text", "fallbackDate"], async (userId, v) => {
    const r = await addPastedAds(userId, { competitorId: v.competitorId, text: v.text, fallbackDate: v.fallbackDate || undefined });
    if (!r.ok) return r;
    const parts = [r.added && `Saved ${r.added} new ${r.added === 1 ? "ad" : "ads"}`, r.updated && `updated ${r.updated} already saved`].filter(Boolean).join(", ");
    return { ok: true, message: `${parts[0].toUpperCase()}${parts.slice(1)}.` };
  });
}

export async function removeAdAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["adId"], async (userId, v) => {
    const r = await removeAd(userId, v.adId);
    return r.ok ? { ok: true, message: "Removed." } : r;
  });
}

export async function saveEconomicsAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["clientId", ...ECONOMICS_FIELDS], async (userId, v) => {
    const parsed = parseEconomics(v as unknown as EconomicsText);
    if (!parsed.ok) return { ok: false, message: `Check these: ${parsed.missing.join(", ")}. Use 0 if there is none.` };
    const r = await saveEconomics(userId, v.clientId, parsed.value);
    return r.ok ? { ok: true, message: "Saved." } : r;
  });
}

export async function setCapabilityAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["id", "enabled"], async (userId, v) => {
    const r = await setCapability(userId, v.id, v.enabled === "true");
    return r.ok ? { ok: true, message: "" } : r;
  });
}

export async function linkAccountAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["clientId", "accountId"], async (userId, v) => {
    const r = await linkAccount(userId, v.clientId, v.accountId);
    return r.ok ? { ok: true, message: v.accountId ? "Saved, and the last 30 days are loaded." : "Removed." } : r;
  });
}

export async function syncAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, ["clientId"], async (userId, v) => {
    const r = await syncClient(userId, v.clientId);
    return r.ok ? { ok: true, message: "Up to date." } : r;
  });
}

export async function disconnectAction(_: FormState, form: FormData): Promise<FormState> {
  return run(form, [], async (userId) => {
    const r = await disconnect(userId);
    if (!r.ok) return r;
    return { ok: true, message: r.revoked ? "Disconnected. The key and loaded results are deleted." : "The key and loaded results are deleted here. Meta did not confirm, so also remove the app in Facebook under Settings, Business integrations." };
  });
}

// The office page keeps its own copy of the chats, so these only say whether the change was saved.
async function saved(work: (userId: string) => Promise<unknown>): Promise<boolean> {
  try {
    const userId = await currentUserId();
    return userId ? (await work(userId)) !== false : false;
  } catch (error) {
    console.error("agent chat change failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

export async function keepAnswerAction(id: string, kept: boolean): Promise<boolean> {
  return saved((userId) => keepExchange(userId, String(id), kept === true));
}
export async function settleHandoffAction(id: string, index: number): Promise<boolean> {
  return saved((userId) => settleHandoff(userId, String(id), Number(index)));
}
export async function clearChatAction(agent: string): Promise<boolean> {
  return saved(async (userId) => clearChat(userId, String(agent), (await getBusiness(userId))?.id ?? null));
}
