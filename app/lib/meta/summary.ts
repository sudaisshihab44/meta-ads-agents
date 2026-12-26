import { orderProfit, type OrderEconomics } from "../profit/engine";
import { addDays, adProfitMinor, totals, type CampaignRow, type DayRow, type Totals } from "./numbers";

// Fewer purchases than this say little, so the result is shown with a warning.
export const FEW_PURCHASES = 20;

export interface Summary {
  from: string; to: string; week: Totals; before: Totals;
  running: number; dailyBudget: number; runningWithoutDaily: number;
  profit: number | null; // null when it cannot be worked out
  limit: number | null; // most to pay per order
  whyNoProfit: "numbers" | "currency" | null;
}

// Seven full days, ending the day before the last load, next to the seven before that. Today is never judged half done.
export function summarise(campaigns: CampaignRow[], days: DayRow[], loadedTo: string, currency: string, economics: OrderEconomics | null): Summary {
  const [from, to] = [addDays(loadedTo, -7), addDays(loadedTo, -1)];
  const week = totals(days, from, to);
  const active = campaigns.filter((c) => c.status === "ACTIVE");
  const usable = economics && currency === "INR" ? economics : null; // order numbers are entered in rupees
  const order = usable && orderProfit(usable);
  return {
    from, to, week, before: totals(days, addDays(loadedTo, -14), addDays(loadedTo, -8)),
    running: active.length, dailyBudget: active.reduce((sum, c) => sum + (c.daily ?? 0), 0), runningWithoutDaily: active.filter((c) => c.daily === null).length,
    profit: usable && order ? adProfitMinor(week, order.contributionMinor, usable.adTaxBp) : null,
    limit: order?.breakEvenCpaMinor ?? null,
    whyNoProfit: usable ? null : economics ? "currency" : "numbers",
  };
}

export function campaignStatus(status: string): string {
  const names: Record<string, string> = { ACTIVE: "Running", PAUSED: "Paused", ARCHIVED: "Archived", DELETED: "Deleted", IN_PROCESS: "Being processed", WITH_ISSUES: "Has a problem", NOT_LISTED: "Archived or deleted" };
  return names[status] ?? "Unknown";
}
