import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkPermissions } from "./client";
import { dialogUrl } from "./config";
import { decryptToken, encryptToken } from "./crypto";
import { problemFor } from "./errors";
import { addDays, adProfitMinor, budgetMinor, purchaseFigure, todayIn, toRows, type DayRow } from "./numbers";
import { summarise } from "./summary";

describe("read-only rule", () => {
  it("accepts ads_read alone and refuses anything that can change ads or manage a business", () => {
    expect(checkPermissions(["ads_read", "public_profile"])).toEqual({ access: "ok" });
    expect(checkPermissions(["public_profile"])).toEqual({ access: "missing" });
    for (const p of ["ads_management", "business_management", "pages_manage_ads"]) expect(checkPermissions(["ads_read", p])).toEqual({ access: "too-much", extra: [p] });
  });
  it("sends the login configuration, not a list of rights, and never the secret", () => {
    const url = dialogUrl({ appId: "1", appSecret: "hush", configId: "2", key: Buffer.alloc(32) }, "st");
    expect(url.origin).toBe("https://www.facebook.com");
    expect(url.searchParams.get("config_id")).toBe("2");
    expect(url.searchParams.has("scope")).toBe(false);
    expect(url.toString()).not.toContain("hush");
  });
});

describe("stored key", () => {
  const key = randomBytes(32);
  it("opens only with the right key, agency and untouched text", () => {
    const stored = encryptToken("secret-token", key, "org-a");
    expect(stored).not.toContain("secret-token");
    expect(decryptToken(stored, key, "org-a")).toBe("secret-token");
    expect(() => decryptToken(stored, key, "org-b")).toThrow();
    expect(() => decryptToken(stored, randomBytes(32), "org-a")).toThrow();
    expect(() => decryptToken(`${stored.slice(0, -3)}AAA`, key, "org-a")).toThrow();
  });
});

describe("Meta's numbers", () => {
  it("handles currencies with and without a smaller unit", () => {
    expect(budgetMinor("150000", "INR")).toBe(150_000); // ₹1,500
    expect(budgetMinor("1500", "JPY")).toBe(150_000); // ¥1,500
    expect(budgetMinor("0", "INR")).toBeNull();
  });
  it("counts a purchase once, although Meta lists it under several names", () => {
    expect(purchaseFigure([{ action_type: "purchase", value: "4" }, { action_type: "omni_purchase", value: "5" }])).toBe(5);
    expect(purchaseFigure([{ action_type: "link_click", value: "9" }])).toBe(0);
  });
  it("adds up ad set budgets and keeps spend of deleted campaigns", () => {
    const r = toRows({ campaigns: [{ id: "a", name: "A", effective_status: "ACTIVE" }], adSets: [{ campaign_id: "a", effective_status: "ACTIVE", daily_budget: "100" }, { campaign_id: "a", effective_status: "ACTIVE", daily_budget: "50" }], insights: [{ campaign_id: "z", campaign_name: "Z", date_start: "2026-12-01", spend: "1.10" }] }, "INR");
    expect(r.campaigns).toEqual([{ id: "a", name: "A", status: "ACTIVE", daily: 150, lifetime: null }, { id: "z", name: "Z", status: "NOT_LISTED", daily: null, lifetime: null }]);
    expect(r.days[0].spend).toBe(110);
  });
  it("uses the ad account's own date", () => {
    const now = new Date("2026-12-25T20:00:00Z");
    expect([todayIn("Asia/Kolkata", now), todayIn("America/New_York", now)]).toEqual(["2026-12-26", "2026-12-25"]);
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("sorts Meta's errors", () => {
    expect([problemFor(190, 400), problemFor(200, 403), problemFor(17, 400), problemFor(100, 400), problemFor(undefined, 503)]).toEqual(["expired", "permission", "busy", "other", "busy"]);
  });
});

describe("weekly answer", () => {
  const day = (d: string, spend: number, purchases: number): DayRow => ({ campaign: "a", day: d, spend, impressions: 0, clicks: 0, purchases, value: 0 });
  const economics = { orderValueMinor: 100_000, marginBp: 6000, fulfilmentMinor: 10_000, returnRateBp: 1000, returnCostMinor: 5_000, adTaxBp: 1800, agencyFeeMinor: 0 };
  const days = [day("2026-12-11", 1, 0), day("2026-12-12", 20_000, 1), day("2026-12-18", 30_000, 1), day("2026-12-19", 100_000, 4), day("2026-12-25", 100_000, 4), day("2026-12-26", 999_999, 0)];
  it("compares two full weeks and leaves today out", () => {
    const s = summarise([], days, "2026-12-26", "INR", economics);
    expect([s.from, s.to, s.week.spend, s.before.spend]).toEqual(["2026-12-19", "2026-12-25", 200_000, 50_000]);
    expect(s.profit).toBe(112_000); // 8 x 435 - 2000 - 18% tax of 360 = 1120
  });
  it("gives no profit without order numbers or in another currency", () => {
    expect(summarise([], days, "2026-12-26", "INR", null)).toMatchObject({ profit: null, whyNoProfit: "numbers" });
    expect(summarise([], days, "2026-12-26", "USD", economics)).toMatchObject({ profit: null, limit: null, whyNoProfit: "currency" });
  });
  it("breaks even exactly at the limit", () => {
    expect(adProfitMinor({ spend: 43_500, impressions: 0, clicks: 0, purchases: 1, value: 0 }, 43_500, 0)).toBe(0);
  });
});
