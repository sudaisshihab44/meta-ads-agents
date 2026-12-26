import type { OrderEconomics } from "./engine";

export const ECONOMICS_FIELDS = ["orderValue", "margin", "fulfilment", "returnRate", "returnCost", "adTax", "agencyFee"] as const;
export type EconomicsField = (typeof ECONOMICS_FIELDS)[number];
export type EconomicsText = Record<EconomicsField, string>;

// "1,25,000.50" to 12500050. Null when it is not a plain amount.
export function parseAmount(text: string): number | null {
  const value = text.replace(/[₹,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, part = ""] = value.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

// "18.5" to 1850 basis points, from 0 to 100%.
export function parsePercent(text: string): number | null {
  const value = text.replace(/[%\s]/g, "");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null;
  const bp = Math.round(Number(value) * 100);
  return bp <= 10_000 ? bp : null;
}

const NAMES: Record<EconomicsField, string> = {
  orderValue: "average order value", margin: "gross margin", fulfilment: "delivery and payment cost", returnRate: "return rate",
  returnCost: "extra cost per return", adTax: "tax on ad spend", agencyFee: "agency fee",
};

export function parseEconomics(t: EconomicsText): { ok: true; value: OrderEconomics } | { ok: false; missing: string[] } {
  const v = {
    orderValue: parseAmount(t.orderValue), margin: parsePercent(t.margin), fulfilment: parseAmount(t.fulfilment), returnRate: parsePercent(t.returnRate),
    returnCost: parseAmount(t.returnCost), adTax: parsePercent(t.adTax), agencyFee: parseAmount(t.agencyFee),
  };
  const missing = ECONOMICS_FIELDS.filter((f) => v[f] === null || (f === "orderValue" && v[f] === 0)).map((f) => NAMES[f]);
  if (missing.length) return { ok: false, missing };
  return { ok: true, value: { orderValueMinor: v.orderValue!, marginBp: v.margin!, fulfilmentMinor: v.fulfilment!, returnRateBp: v.returnRate!, returnCostMinor: v.returnCost!, adTaxBp: v.adTax!, agencyFeeMinor: v.agencyFee! } };
}

const plain = (n: number) => (n / 100).toString();
export function economicsToText(e: OrderEconomics | null): EconomicsText {
  if (!e) return { orderValue: "", margin: "", fulfilment: "", returnRate: "", returnCost: "", adTax: "", agencyFee: "" };
  return { orderValue: plain(e.orderValueMinor), margin: plain(e.marginBp), fulfilment: plain(e.fulfilmentMinor), returnRate: plain(e.returnRateBp), returnCost: plain(e.returnCostMinor), adTax: plain(e.adTaxBp), agencyFee: plain(e.agencyFeeMinor) };
}
