// Profit per order (build prompt, 6.6). Pure functions on integer minor units and basis points.

export interface OrderEconomics {
  orderValueMinor: number;
  marginBp: number;
  fulfilmentMinor: number; // delivery and payment cost, paid on every order sent
  returnRateBp: number; // returned orders and refused cash-on-delivery
  returnCostMinor: number; // extra cost of each return, such as return shipping
  adTaxBp: number; // tax on ad spend that cannot be claimed back
  agencyFeeMinor: number; // per month
}

export interface OrderProfit {
  goodsMinor: number;
  fulfilmentMinor: number;
  returnsMinor: number;
  contributionMinor: number; // left before ads; can be negative
  adTaxMinor: number;
  breakEvenCpaMinor: number | null; // null when ads cannot be profitable
  breakEvenRoas: number | null;
  ordersToCoverFee: number | null;
}

const BP = 10_000;

// A returned order earns no margin and still costs its delivery. Goods are assumed to be resaleable.
export function orderProfit(e: OrderEconomics): OrderProfit {
  const marginMinor = Math.round((e.orderValueMinor * e.marginBp) / BP);
  const returnsMinor = Math.round((e.returnRateBp * (marginMinor + e.returnCostMinor)) / BP);
  const contributionMinor = marginMinor - e.fulfilmentMinor - returnsMinor;
  const base = { goodsMinor: e.orderValueMinor - marginMinor, fulfilmentMinor: e.fulfilmentMinor, returnsMinor, contributionMinor };
  // Rounded down, so the limit shown is never above the true one.
  const cpa = contributionMinor > 0 ? Math.floor((contributionMinor * BP) / (BP + e.adTaxBp)) : 0;
  if (cpa <= 0) return { ...base, adTaxMinor: 0, breakEvenCpaMinor: null, breakEvenRoas: null, ordersToCoverFee: null };
  return {
    ...base,
    adTaxMinor: contributionMinor - cpa,
    breakEvenCpaMinor: cpa,
    breakEvenRoas: e.orderValueMinor / cpa,
    ordersToCoverFee: Math.ceil(e.agencyFeeMinor / contributionMinor),
  };
}
