import { z } from "zod";
import { withUser } from "../db/tenant";
import { agencyContextFor } from "../research/load";
import type { Result } from "../research/manage";
import { checkPermissions, exchangeCode, grantedPermissions, listAdAccounts, readAccount, revokeAccess, userName, type AccessCheck, type AccountChoice } from "./client";
import { metaConfig, type MetaConfig } from "./config";
import { decryptToken, encryptToken } from "./crypto";
import { MetaError, metaMessage } from "./errors";
import { addDays, todayIn, toRows, type CampaignRow, type DayRow } from "./numbers";

const DAYS = 30;
const NOT_ALLOWED = "Only an owner or manager can do this.";

async function editor(userId: string): Promise<string | null> {
  const context = await agencyContextFor(userId);
  return context && context.role !== "analyst" ? context.orgId : null;
}

export async function canEdit(userId: string): Promise<boolean> {
  return (await editor(userId)) !== null;
}

export async function connect(userId: string, config: MetaConfig, code: string): Promise<AccessCheck> {
  const orgId = await editor(userId);
  if (!orgId) throw new Error(NOT_ALLOWED);
  const { token, expiresAt } = await exchangeCode(config, code);
  const check = checkPermissions(await grantedPermissions(config, token));
  if (check.access !== "ok") {
    await revokeAccess(config, token).catch(() => {}); // never keep a key that can do more than read
    return check;
  }
  const name = await userName(config, token);
  await withUser(userId, async (c) => {
    await c.query(
      `insert into meta_connections (org_id, token_cipher, meta_user_name, expires_at, connected_by) values ($1, $2, $3, $4, $5)
       on conflict (org_id) do update set token_cipher = excluded.token_cipher, meta_user_name = excluded.meta_user_name, expires_at = excluded.expires_at,
         needs_reconnect = false, connected_by = excluded.connected_by, connected_at = now()`,
      [orgId, encryptToken(token, config.key, orgId), name, expiresAt, userId]);
    await c.query("insert into audit_log (org_id, actor_user_id, action) values ($1, $2, 'meta.connected_read_only')", [orgId, userId]);
  });
  return check;
}

export interface Connection { name: string; expiresMs: number | null; needsReconnect: boolean }

export async function getConnection(userId: string): Promise<Connection | null> {
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ meta_user_name: string; expires_at: Date | null; ended: boolean }>(
      "select meta_user_name, expires_at, needs_reconnect or coalesce(expires_at <= now(), false) as ended from meta_connections");
    return rows[0] ? { name: rows[0].meta_user_name, expiresMs: rows[0].expires_at?.getTime() ?? null, needsReconnect: rows[0].ended } : null;
  });
}

// Runs a reading job with the stored key. The key never leaves this file and the client it calls.
async function withToken<T>(userId: string, orgId: string, config: MetaConfig, work: (token: string) => Promise<T>): Promise<T> {
  const { rows } = await withUser(userId, (c) => c.query<{ token_cipher: string }>("select token_cipher from meta_connections where org_id = $1", [orgId]));
  if (!rows[0]) throw new MetaError("expired", "not connected");
  let token: string;
  try { token = decryptToken(rows[0].token_cipher, config.key, orgId); } catch { throw new MetaError("expired", "stored key cannot be opened"); }
  try {
    return await work(token);
  } catch (error) {
    if (error instanceof MetaError && error.problem === "expired") {
      await withUser(userId, (c) => c.query("update meta_connections set needs_reconnect = true where org_id = $1 and token_cipher = $2", [orgId, rows[0].token_cipher]));
    }
    throw error;
  }
}

type Accounts = { ok: true; accounts: AccountChoice[] } | { ok: false; message: string };

export async function availableAccounts(userId: string): Promise<Accounts> {
  const config = metaConfig();
  const orgId = await editor(userId);
  if (!config || !orgId) return { ok: false, message: config ? NOT_ALLOWED : "The Meta settings are not filled in yet." };
  try {
    return { ok: true, accounts: await withToken(userId, orgId, config, (t) => listAdAccounts(config, t)) };
  } catch (error) {
    if (error instanceof MetaError) { console.error(error.message); return { ok: false, message: metaMessage(error.problem) }; }
    throw error;
  }
}

export interface LinkedAccount {
  clientId: string; clientName: string; accountId: string; name: string; currency: string; timeZone: string;
  syncedMs: number | null; from: string | null; to: string | null; error: string | null;
}

export async function listLinkedAccounts(userId: string): Promise<LinkedAccount[]> {
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ client_id: string; client: string; account_id: string; name: string; currency: string; time_zone: string; synced_at: Date | null; f: string | null; t: string | null; sync_error: string | null }>(
      `select a.client_id, cl.name as client, a.account_id, a.name, a.currency, a.time_zone, a.synced_at, a.synced_from::text as f, a.synced_to::text as t, a.sync_error
         from ad_accounts a join clients cl on cl.id = a.client_id order by lower(cl.name)`);
    return rows.map((r) => ({ clientId: r.client_id, clientName: r.client, accountId: r.account_id, name: r.name, currency: r.currency, timeZone: r.time_zone, syncedMs: r.synced_at?.getTime() ?? null, from: r.f, to: r.t, error: r.sync_error }));
  });
}

// An empty accountId unlinks the client and deletes what was read for it.
export async function linkAccount(userId: string, clientId: string, accountId: string): Promise<Result> {
  const orgId = await editor(userId);
  if (!orgId) return { ok: false, message: NOT_ALLOWED };
  if (!z.guid().safeParse(clientId).success) return { ok: false, message: "That business was not found." };
  if (!accountId) {
    await withUser(userId, (c) => c.query("delete from ad_accounts where client_id = $1 and org_id = $2", [clientId, orgId]));
    return { ok: true };
  }
  // Asked again here, so only an account this Facebook login can really see is accepted.
  const available = await availableAccounts(userId);
  if (!available.ok) return available;
  const account = available.accounts.find((a) => a.id === accountId);
  if (!account) return { ok: false, message: "Choose an ad account from the list." };
  try {
    await withUser(userId, async (c) => {
      await c.query("delete from ad_accounts where client_id = $1 and org_id = $2 and account_id <> $3", [clientId, orgId, accountId]);
      await c.query(
        `insert into ad_accounts (client_id, org_id, account_id, name, currency, time_zone) values ($1, $2, $3, $4, $5, $6)
         on conflict (client_id) do update set name = excluded.name, currency = excluded.currency, time_zone = excluded.time_zone`,
        [clientId, orgId, account.id, account.name, account.currency, account.timeZone]);
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") return { ok: false, message: "Another business here already uses that ad account." };
    if (code === "23503") return { ok: false, message: "That business was not found." };
    throw error;
  }
  return syncClient(userId, clientId);
}

export async function syncClient(userId: string, clientId: string, now = new Date()): Promise<Result> {
  const config = metaConfig();
  const orgId = await editor(userId);
  if (!config || !orgId) return { ok: false, message: config ? NOT_ALLOWED : "The Meta settings are not filled in yet." };
  const account = (await listLinkedAccounts(userId)).find((a) => a.clientId === clientId);
  if (!account) return { ok: false, message: "No ad account is chosen yet." };
  const until = todayIn(account.timeZone, now);
  const since = addDays(until, 1 - DAYS);
  let data: ReturnType<typeof toRows>;
  try {
    data = toRows(await withToken(userId, orgId, config, (t) => readAccount(config, t, account.accountId, { since, until })), account.currency);
  } catch (error) {
    const message = metaMessage(error instanceof MetaError ? error.problem : "other");
    console.error(error instanceof MetaError ? error.message : "Meta: answer could not be read");
    await withUser(userId, (c) => c.query("update ad_accounts set sync_error = $1 where client_id = $2", [message, clientId])); // old figures stay, with their date
    return { ok: false, message };
  }
  await withUser(userId, async (c) => {
    // Lock the row: two refreshes at once must not mix, and the account may have changed meanwhile.
    const held = await c.query("select 1 from ad_accounts where client_id = $1 and account_id = $2 for update", [clientId, account.accountId]);
    if (!held.rowCount) return;
    await c.query("delete from meta_campaigns where client_id = $1", [clientId]);
    await c.query(
      `insert into meta_campaigns (client_id, org_id, campaign_id, name, status, daily_budget_minor, lifetime_budget_minor)
       select $1, $2, id, name, status, daily, lifetime from jsonb_to_recordset($3::jsonb) as x(id text, name text, status text, daily bigint, lifetime bigint)`,
      [clientId, orgId, JSON.stringify(data.campaigns)]);
    await c.query(
      `insert into insights_daily (client_id, org_id, campaign_id, day, spend_minor, impressions, link_clicks, purchases, purchase_value_minor)
       select $1, $2, campaign, day, spend, impressions, clicks, purchases, value
         from jsonb_to_recordset($3::jsonb) as x(campaign text, day date, spend bigint, impressions bigint, clicks bigint, purchases numeric, value bigint)`,
      [clientId, orgId, JSON.stringify(data.days)]);
    await c.query("update ad_accounts set synced_at = now(), synced_from = $1, synced_to = $2, sync_error = null where client_id = $3", [since, until, clientId]);
  });
  return { ok: true };
}

export async function readSaved(userId: string, clientId: string): Promise<{ campaigns: CampaignRow[]; days: DayRow[] }> {
  return withUser(userId, async (c) => {
    const campaigns = await c.query<{ campaign_id: string; name: string; status: string; daily_budget_minor: string | null; lifetime_budget_minor: string | null }>(
      "select campaign_id, name, status, daily_budget_minor, lifetime_budget_minor from meta_campaigns where client_id = $1", [clientId]);
    const days = await c.query<{ campaign_id: string; day: string; spend_minor: string; impressions: string; link_clicks: string; purchases: string; purchase_value_minor: string }>(
      "select campaign_id, day::text as day, spend_minor, impressions, link_clicks, purchases, purchase_value_minor from insights_daily where client_id = $1 order by day", [clientId]);
    const n = (v: string | null) => (v === null ? null : Number(v));
    return {
      campaigns: campaigns.rows.map((r) => ({ id: r.campaign_id, name: r.name, status: r.status, daily: n(r.daily_budget_minor), lifetime: n(r.lifetime_budget_minor) })),
      days: days.rows.map((r) => ({ campaign: r.campaign_id, day: r.day, spend: Number(r.spend_minor), impressions: Number(r.impressions), clicks: Number(r.link_clicks), purchases: Number(r.purchases), value: Number(r.purchase_value_minor) })),
    };
  });
}

// Takes back access at Meta, then deletes the key and everything that was read.
export async function disconnect(userId: string): Promise<Result<{ revoked: boolean }>> {
  const orgId = await editor(userId);
  if (!orgId) return { ok: false, message: NOT_ALLOWED };
  const config = metaConfig();
  let revoked = false;
  if (config) {
    try { await withToken(userId, orgId, config, (t) => revokeAccess(config, t)); revoked = true; } catch { /* the key is still deleted here */ }
  }
  await withUser(userId, async (c) => {
    await c.query("delete from ad_accounts where org_id = $1", [orgId]);
    await c.query("delete from meta_connections where org_id = $1", [orgId]);
    await c.query("insert into audit_log (org_id, actor_user_id, action) values ($1, $2, 'meta.disconnected')", [orgId, userId]);
  });
  return { ok: true, revoked };
}
