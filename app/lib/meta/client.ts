import { createHmac } from "node:crypto";
import { z } from "zod";
import { graphUrl, redirectUri, type MetaConfig } from "./config";
import { MetaError, problemFor } from "./errors";

// Everything Control ever asks Meta. Reading only: `get` is the single way to fetch data, and the
// one other request, in `revokeAccess`, removes this app's own access. Nothing here can change an ad.

const TIMEOUT_MS = 30_000;
const MAX_PAGES = 40;

async function request(url: URL, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new MetaError("busy", "no answer"); // the original error could contain the address
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = z.object({ error: z.object({ code: z.number(), error_subcode: z.number().optional() }) }).safeParse(body);
    const code = error.success ? error.data.error.code : undefined;
    throw new MetaError(problemFor(code, response.status), `status ${response.status}, code ${code ?? "none"}, subcode ${error.success ? error.data.error.error_subcode ?? "none" : "none"}`);
  }
  return body;
}

// Meta asks for a fresh time-stamped proof on every server call.
function signed(config: MetaConfig, token: string, path: string, params: Record<string, string>): [URL, HeadersInit] {
  const url = graphUrl(path);
  const time = Math.floor(Date.now() / 1000).toString();
  const proof = createHmac("sha256", config.appSecret).update(`${token}|${time}`).digest("hex");
  url.search = new URLSearchParams({ ...params, appsecret_proof: proof, appsecret_time: time }).toString();
  return [url, { authorization: `Bearer ${token}` }];
}

async function get<T>(config: MetaConfig, token: string, path: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
  const [url, headers] = signed(config, token, path, params);
  const parsed = schema.safeParse(await request(url, { method: "GET", headers }));
  if (!parsed.success) throw new MetaError("other", `unexpected answer from ${path.replace(/\d+/g, "#")}`);
  return parsed.data;
}

async function getAll<T>(config: MetaConfig, token: string, path: string, params: Record<string, string>, item: z.ZodType<T>): Promise<T[]> {
  const page = z.object({ data: z.array(item), paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() }).optional() });
  const all: T[] = [];
  let after: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const answer = await get(config, token, path, after ? { ...params, after } : params, page);
    all.push(...answer.data);
    if (!answer.paging?.next) return all;
    // Only the cursor is used: the ready-made "next" address contains the key.
    const cursor = answer.paging.cursors?.after;
    if (!cursor || cursor === after) throw new MetaError("other", "paging stopped early");
    after = cursor;
  }
  throw new MetaError("other", "too many pages"); // never show part of the data as all of it
}

const Token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive().optional() });

async function tokenFor(config: MetaConfig, params: Record<string, string>) {
  const url = graphUrl("oauth/access_token");
  url.search = new URLSearchParams({ client_id: config.appId, client_secret: config.appSecret, ...params }).toString();
  const parsed = Token.safeParse(await request(url, { method: "GET" }));
  if (!parsed.success) throw new MetaError("other", "unexpected answer to the login");
  return parsed.data;
}

// The one-time code becomes a key that lasts about 60 days.
export async function exchangeCode(config: MetaConfig, code: string): Promise<{ token: string; expiresAt: Date | null }> {
  const short = await tokenFor(config, { code, redirect_uri: redirectUri() });
  const long = await tokenFor(config, { grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
  return { token: long.access_token, expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000) : null };
}

const READ_ONLY = new Set(["ads_read", "public_profile", "email"]);

export type AccessCheck = { access: "ok" | "missing" } | { access: "too-much"; extra: string[] };
export function checkPermissions(granted: string[]): AccessCheck {
  const extra = granted.filter((p) => !READ_ONLY.has(p));
  if (extra.length) return { access: "too-much", extra };
  return { access: granted.includes("ads_read") ? "ok" : "missing" };
}

export async function grantedPermissions(config: MetaConfig, token: string): Promise<string[]> {
  const rows = await getAll(config, token, "me/permissions", {}, z.object({ permission: z.string(), status: z.string() }));
  return rows.filter((r) => r.status === "granted").map((r) => r.permission);
}

export async function userName(config: MetaConfig, token: string): Promise<string> {
  return (await get(config, token, "me", { fields: "name" }, z.object({ name: z.string() }))).name;
}

export interface AccountChoice { id: string; name: string; currency: string; timeZone: string }

export async function listAdAccounts(config: MetaConfig, token: string): Promise<AccountChoice[]> {
  const rows = await getAll(config, token, "me/adaccounts", { fields: "account_id,name,currency,timezone_name", limit: "100" },
    z.object({ account_id: z.string().regex(/^\d+$/), name: z.string().optional(), currency: z.string().length(3), timezone_name: z.string() }));
  return rows.map((r) => ({ id: r.account_id, name: r.name || r.account_id, currency: r.currency, timeZone: r.timezone_name }));
}

const Budget = z.string().regex(/^\d+$/).optional();
const CampaignRow = z.object({ id: z.string(), name: z.string(), effective_status: z.string(), daily_budget: Budget, lifetime_budget: Budget });
const AdSetRow = z.object({ campaign_id: z.string(), effective_status: z.string(), daily_budget: Budget });
const Actions = z.array(z.object({ action_type: z.string(), value: z.string() })).optional();
const InsightRow = z.object({
  campaign_id: z.string(), campaign_name: z.string(), date_start: z.string().regex(/^\d{4}-\d\d-\d\d$/), spend: z.string(),
  impressions: z.string().optional(), inline_link_clicks: z.string().optional(), actions: Actions, action_values: Actions,
});
export type RawCampaign = z.infer<typeof CampaignRow>;
export type RawAdSet = z.infer<typeof AdSetRow>;
export type RawInsight = z.infer<typeof InsightRow>;

export async function readAccount(config: MetaConfig, token: string, accountId: string, range: { since: string; until: string }) {
  const act = `act_${accountId}`;
  const [campaigns, adSets, insights] = await Promise.all([
    getAll(config, token, `${act}/campaigns`, { fields: "id,name,effective_status,daily_budget,lifetime_budget", limit: "200" }, CampaignRow),
    getAll(config, token, `${act}/adsets`, { fields: "campaign_id,effective_status,daily_budget", effective_status: '["ACTIVE"]', limit: "200" }, AdSetRow),
    getAll(config, token, `${act}/insights`, {
      level: "campaign", time_increment: "1", time_range: JSON.stringify(range), use_unified_attribution_setting: "true",
      fields: "campaign_id,campaign_name,spend,impressions,inline_link_clicks,actions,action_values", limit: "200",
    }, InsightRow),
  ]);
  return { campaigns, adSets, insights };
}

// Disconnecting: takes back the access this app was given. It does not touch any ad.
export async function revokeAccess(config: MetaConfig, token: string): Promise<void> {
  const [url, headers] = signed(config, token, "me/permissions", {});
  await request(url, { method: "DELETE", headers });
}
