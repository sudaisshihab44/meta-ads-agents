import type { RawAdSet, RawCampaign, RawInsight } from "./client";

// Meta's words turned into rows. Pure functions; money ends up in hundredths of the currency.

// Meta gives budgets in the smallest unit, and these currencies have no smaller unit.
const WHOLE = new Set(["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"]);
export const budgetMinor = (raw: string | undefined, currency: string): number | null =>
  !raw || raw === "0" ? null : Number(raw) * (WHOLE.has(currency) ? 100 : 1);

export function amountMinor(text: string): number {
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) throw new Error("Meta sent an amount that is not a number.");
  return Math.round(value * 100);
}

// Meta reports the same purchase under several names. Take one, never the sum.
const PURCHASE = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
export function purchaseFigure(rows: { action_type: string; value: string }[] | undefined): number {
  for (const type of PURCHASE) {
    const found = rows?.find((r) => r.action_type === type);
    if (found) { const n = Number(found.value); return Number.isFinite(n) && n > 0 ? n : 0; }
  }
  return 0;
}

export interface CampaignRow { id: string; name: string; status: string; daily: number | null; lifetime: number | null }
export interface DayRow { campaign: string; day: string; spend: number; impressions: number; clicks: number; purchases: number; value: number }

export function toRows(raw: { campaigns: RawCampaign[]; adSets: RawAdSet[]; insights: RawInsight[] }, currency: string): { campaigns: CampaignRow[]; days: DayRow[] } {
  const setBudgets = new Map<string, number>();
  for (const s of raw.adSets) {
    const daily = s.effective_status === "ACTIVE" ? budgetMinor(s.daily_budget, currency) : null;
    if (daily) setBudgets.set(s.campaign_id, (setBudgets.get(s.campaign_id) ?? 0) + daily);
  }
  const campaigns = new Map<string, CampaignRow>(raw.campaigns.map((c) => [c.id, {
    id: c.id, name: c.name, status: c.effective_status,
    daily: budgetMinor(c.daily_budget, currency) ?? setBudgets.get(c.id) ?? null, // budgets can sit on the ad sets instead
    lifetime: budgetMinor(c.lifetime_budget, currency),
  }]));
  const days = raw.insights.map((i): DayRow => {
    // Archived and deleted campaigns are missing from the list but their spend still counts.
    if (!campaigns.has(i.campaign_id)) campaigns.set(i.campaign_id, { id: i.campaign_id, name: i.campaign_name, status: "NOT_LISTED", daily: null, lifetime: null });
    return {
      campaign: i.campaign_id, day: i.date_start, spend: amountMinor(i.spend), impressions: Number(i.impressions ?? 0), clicks: Number(i.inline_link_clicks ?? 0),
      purchases: purchaseFigure(i.actions), value: Math.round(purchaseFigure(i.action_values) * 100),
    };
  });
  return { campaigns: [...campaigns.values()], days };
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Today's date where the ad account is, since Meta counts days in the account's time zone.
export function todayIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const p = (type: string) => parts.find((x) => x.type === type)!.value;
  return `${p("year")}-${p("month")}-${p("day")}`;
}

export interface Totals { spend: number; impressions: number; clicks: number; purchases: number; value: number }
export function totals(days: DayRow[], from: string, to: string): Totals {
  const t: Totals = { spend: 0, impressions: 0, clicks: 0, purchases: 0, value: 0 };
  for (const d of days) if (d.day >= from && d.day <= to) for (const k of ["spend", "impressions", "clicks", "purchases", "value"] as const) t[k] += d[k];
  return t;
}

// Build prompt 6.6, without the monthly agency fee. Tax is in basis points.
export const adProfitMinor = (t: Totals, contributionMinor: number, adTaxBp: number): number =>
  Math.round(t.purchases * contributionMinor - t.spend - (t.spend * adTaxBp) / 10_000);

export function money(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(minor / 100);
}
export const count = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(n);
