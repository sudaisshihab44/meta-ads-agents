import { withUser } from "../db/tenant";
import { addDays, money, totals } from "../meta/numbers";
import { listLinkedAccounts, readSaved } from "../meta/store";
import { campaignStatus, summarise } from "../meta/summary";
import { orderProfit } from "../profit/engine";
import { wholeRupees } from "../profit/money";
import { listClientOverviews, type ClientOverview } from "../profit/store";
import { daysRunning } from "../research/score";

const ASKED = "claude.asked";

// Counts a question before it is sent, so the daily limit holds even if several arrive at once.
export async function takeQuestion(userId: string, orgId: string, limit: number): Promise<{ ok: boolean; left: number }> {
  return withUser(userId, async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [`ask:${orgId}`]);
    const used = await count(c, orgId);
    if (used >= limit) return { ok: false, left: 0 };
    await c.query("insert into audit_log (org_id, actor_user_id, action) values ($1, $2, $3)", [orgId, userId, ASKED]);
    return { ok: true, left: limit - used - 1 };
  });
}

export async function questionsLeft(userId: string, orgId: string, limit: number): Promise<number> {
  return withUser(userId, async (c) => Math.max(0, limit - (await count(c, orgId))));
}

async function count(c: Parameters<Parameters<typeof withUser>[1]>[0], orgId: string): Promise<number> {
  const { rows } = await c.query<{ n: number }>("select count(*)::int as n from audit_log where org_id = $1 and action = $2 and created_at > now() - interval '24 hours'", [orgId, ASKED]);
  return rows[0].n;
}

function costs(client: ClientOverview) {
  const e = client.economics;
  if (!e) return "not entered yet";
  const p = orderProfit(e);
  return {
    order_value: wholeRupees(e.orderValueMinor), gross_margin: `${e.marginBp / 100}%`, delivery_and_payment: wholeRupees(e.fulfilmentMinor),
    returned_orders: `${e.returnRateBp / 100}%`, cost_of_each_return: wholeRupees(e.returnCostMinor), tax_on_ads: `${e.adTaxBp / 100}%`, agency_fee_per_month: wholeRupees(e.agencyFeeMinor),
    most_to_spend_on_ads_per_order: p.breakEvenCpaMinor === null ? "ads cannot be profitable at these numbers" : wholeRupees(p.breakEvenCpaMinor),
    return_on_ad_spend_needed: p.breakEvenRoas ? p.breakEvenRoas.toFixed(2) : null,
  };
}

async function adResults(userId: string, client: ClientOverview, accounts: Awaited<ReturnType<typeof listLinkedAccounts>>) {
  const account = accounts.find((a) => a.clientId === client.id);
  if (!account) return "no Meta ad account connected";
  if (!account.to) return "connected, but nothing loaded yet";
  const { campaigns, days } = await readSaved(userId, client.id);
  const s = summarise(campaigns, days, account.to, account.currency, client.economics);
  const m = (n: number) => money(n, account.currency);
  const figures = (t: typeof s.week) => ({ spent: m(t.spend), shown: t.impressions, clicks: t.clicks, purchases: t.purchases, sales: m(t.value), cost_per_purchase: t.purchases > 0 ? m(Math.round(t.spend / t.purchases)) : null });
  return {
    last_7_full_days: { from: s.from, to: s.to, ...figures(s.week), profit_after_ads: s.profit === null ? null : m(s.profit) },
    the_7_days_before: figures(s.before),
    load_problem: account.error,
    campaigns: campaigns.map((c) => ({ c, t: totals(days.filter((d) => d.campaign === c.id), addDays(account.to!, -7), addDays(account.to!, -1)) }))
      .sort((a, b) => b.t.spend - a.t.spend).slice(0, 15)
      .map(({ c, t }) => ({ name: c.name, status: campaignStatus(c.status), daily_budget: c.daily === null ? null : m(c.daily), ...figures(t) })),
  };
}

// What Claude may see: this agency's own saved figures. No emails, keys or ids. Null if the client is not theirs.
export async function askData(userId: string, clientId: string | null, now = new Date()): Promise<string | null> {
  const all = await listClientOverviews(userId);
  const chosen = clientId ? all.filter((c) => c.id === clientId) : all.slice(0, 20);
  if (clientId && !chosen.length) return null;
  const accounts = await listLinkedAccounts(userId);
  const ads = await withUser(userId, async (c) => (await c.query<{ client_id: string; name: string; text: string; start: string }>(
    `select client_id, name, text, start from (
       select co.client_id, co.name, left(coalesce(nullif(a.body_text, ''), a.link_title), 600) as text, a.delivery_start_ms as start,
              row_number() over (partition by co.client_id order by a.delivery_start_ms, a.id) as n
         from competitor_ads a join competitors co on co.id = a.competitor_id where co.client_id = any($1::uuid[])) x
      where n <= $2 order by start`, [chosen.map((c) => c.id), clientId ? 15 : 3])).rows);
  const clients = [];
  for (const client of chosen) {
    clients.push({
      name: client.name, costs: costs(client), meta_ads: await adResults(userId, client, accounts), competitors_saved: client.competitors,
      longest_running_competitor_ads: ads.filter((a) => a.client_id === client.id).map((a) => ({ competitor: a.name, days_since_start: daysRunning(Number(a.start), now.getTime()), text: a.text })),
    });
  }
  return JSON.stringify({ today: now.toISOString().slice(0, 10), clients_in_control: all.length, clients_shown: clients.length, clients });
}
