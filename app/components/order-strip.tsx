import type { OrderEconomics, OrderProfit } from "@/lib/profit/engine";
import { rupees } from "@/lib/profit/money";

export const parts = (profit: OrderProfit) => [
  { label: "Goods", minor: profit.goodsMinor, color: "#5b4690" },
  { label: "Delivery and payment", minor: profit.fulfilmentMinor, color: "#7d68b3" },
  { label: "Returns", minor: profit.returnsMinor, color: "#a493d1" },
  { label: "Tax on ads", minor: profit.adTaxMinor, color: "#d0c5ec" },
  { label: "Left for ads", minor: profit.breakEvenCpaMinor ?? 0, color: "#ffb224" },
];

// One order as a bar: what it costs you, and in yellow what is left to spend on ads.
export function OrderStrip({ economics, profit }: { economics: OrderEconomics; profit: OrderProfit }) {
  const list = parts(profit);
  const total = list.reduce((sum, p) => sum + p.minor, 0);
  return (
    <figure>
      <div aria-hidden className="strip h-20 md:h-24">
        {list.filter((p) => p.minor > 0).map((p) => <i key={p.label} style={{ width: `${(p.minor / total) * 100}%`, background: p.color }} />)}
      </div>
      <figcaption className="mt-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
          {list.map((p) => (
            <div key={p.label} className="flex gap-2.5">
              <span aria-hidden className="mt-1 h-3.5 w-3.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
              <div className="min-w-0">
                <dt className="text-[13px] text-[#d9d0ea]">{p.label}</dt>
                <dd className="font-semibold tabular-nums">{rupees(p.minor)}</dd>
              </div>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] text-[#d9d0ea]">From an average order of {rupees(economics.orderValueMinor)}. Numbers entered by you; the split is an estimate.</p>
      </figcaption>
    </figure>
  );
}
