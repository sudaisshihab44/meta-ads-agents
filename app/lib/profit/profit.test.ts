import { describe, expect, it } from "vitest";
import { orderProfit, type OrderEconomics } from "./engine";
import { rupees, wholeRupees } from "./money";
import { economicsToText, parseAmount, parseEconomics, parsePercent } from "./parse";

// ₹1,000 order, 60% margin, ₹100 delivery, 10% returns costing ₹50 each, 18% ad tax, ₹10,000 fee.
const base: OrderEconomics = { orderValueMinor: 100_000, marginBp: 6000, fulfilmentMinor: 10_000, returnRateBp: 1000, returnCostMinor: 5_000, adTaxBp: 1800, agencyFeeMinor: 1_000_000 };

describe("orderProfit", () => {
  it("works out the break-even by hand-checked figures", () => {
    const p = orderProfit(base);
    expect(p.returnsMinor).toBe(6_500); // 10% of (600 + 50)
    expect(p.contributionMinor).toBe(43_500); // 600 - 100 - 65
    expect(p.breakEvenCpaMinor).toBe(36_864); // 435 / 1.18 = 368.64
    expect(p.breakEvenRoas).toBeCloseTo(2.7127, 3);
    expect(p.ordersToCoverFee).toBe(23); // 10,000 / 435 = 22.99
  });
  it("accounts for every paisa of the order", () => {
    const p = orderProfit(base);
    expect(p.goodsMinor + p.fulfilmentMinor + p.returnsMinor + p.adTaxMinor + p.breakEvenCpaMinor!).toBe(base.orderValueMinor);
  });
  it("never rounds the limit up", () => {
    const p = orderProfit(base);
    expect(p.breakEvenCpaMinor! * 1.18).toBeLessThanOrEqual(p.contributionMinor);
  });
  it("gives no ad limit when an order earns nothing or loses money", () => {
    for (const e of [{ ...base, marginBp: 0 }, { ...base, marginBp: 1000 }, { ...base, returnRateBp: 10_000 }]) {
      expect(orderProfit(e)).toMatchObject({ breakEvenCpaMinor: null, breakEvenRoas: null, ordersToCoverFee: null });
    }
    expect(orderProfit({ ...base, marginBp: 1000 }).contributionMinor).toBeLessThan(0);
  });
});

describe("reading and showing amounts", () => {
  it("reads Indian-style amounts and percentages", () => {
    expect(parseAmount("₹1,25,000.5")).toBe(12_500_050);
    expect(parsePercent("18.5%")).toBe(1850);
    for (const bad of ["", "abc", "-5", "1.234", "1e5"]) expect(parseAmount(bad)).toBeNull();
    expect(parsePercent("101")).toBeNull();
  });
  it("names what is missing, and survives a round trip", () => {
    expect(parseEconomics({ ...economicsToText(base), margin: "" })).toEqual({ ok: false, missing: ["gross margin"] });
    expect(parseEconomics(economicsToText(base))).toEqual({ ok: true, value: base });
  });
  it("formats in the Indian style", () => {
    expect(rupees(12_500_000)).toBe("₹1,25,000");
    expect(wholeRupees(36_864)).toBe("₹368");
  });
});
