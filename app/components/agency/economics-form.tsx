"use client";

import { useActionState, useState } from "react";
import { saveEconomicsAction, type FormState } from "@/app/agency/actions";
import { OrderStrip } from "@/components/order-strip";
import { orderProfit } from "@/lib/profit/engine";
import { rupees, wholeRupees } from "@/lib/profit/money";
import { parseEconomics, type EconomicsField, type EconomicsText } from "@/lib/profit/parse";

const IDLE: FormState = { status: "idle", message: "", values: {} };
const FIELDS: { id: EconomicsField; label: string; unit: string; hint: string }[] = [
  { id: "orderValue", label: "Average order value", unit: "₹", hint: "Leave out GST if you pass it on to the government." },
  { id: "margin", label: "Gross margin", unit: "%", hint: "What is left after paying for the goods." },
  { id: "fulfilment", label: "Delivery and payment cost", unit: "₹", hint: "Per order: shipping, packing, payment fee." },
  { id: "returnRate", label: "Returned or refused orders", unit: "%", hint: "Include cash-on-delivery parcels sent back." },
  { id: "returnCost", label: "Extra cost per return", unit: "₹", hint: "Return shipping, for example. Use 0 if none." },
  { id: "adTax", label: "Tax on ad spend", unit: "%", hint: "Only the part you cannot claim back." },
  { id: "agencyFee", label: "Agency fee per month", unit: "₹", hint: "Use 0 if there is none." },
];

export function EconomicsForm({ clientId, initial, canEdit }: { clientId: string; initial: EconomicsText; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveEconomicsAction, IDLE);
  const [text, setText] = useState(initial);
  const parsed = parseEconomics(text);
  const profit = parsed.ok ? orderProfit(parsed.value) : null;
  const changed = JSON.stringify(parsed) !== JSON.stringify(parseEconomics(initial)); // "1,000" and "1000" are the same

  return (
    <div>
      <section aria-live="polite" className="on-night rounded-xl bg-[var(--night)] p-6 text-white sm:p-8">
        {!parsed.ok || !profit ? (
          <>
            <h2 className="text-2xl font-bold sm:text-[32px] sm:leading-tight">What can one order pay for ads?</h2>
            <p className="mt-2 max-w-prose text-[#d9d0ea]">Fill in the seven numbers below. The answer appears here as you type.</p>
            <div aria-hidden className="mt-6 h-20 rounded-lg border-2 border-dashed border-[#6d58a3] md:h-24" />
          </>
        ) : profit.breakEvenCpaMinor === null ? (
          <>
            <h2 className="text-2xl font-bold sm:text-[32px] sm:leading-tight">Ads cannot be profitable at this price</h2>
            <p className="mt-2 max-w-prose text-[#d9d0ea]">
              {profit.contributionMinor < 0 ? `Each order loses ${rupees(-profit.contributionMinor)} before any ad spend.` : "Each order leaves nothing to pay for ads."} Raise the price or cut a cost first.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold sm:text-[32px] sm:leading-tight">Spend up to {wholeRupees(profit.breakEvenCpaMinor)} on ads to win one order</h2>
            <p className="mt-2 max-w-prose text-[#d9d0ea]">
              That is the break-even point. Above it, each order loses money. In Ads Manager, look for a return (ROAS) above {(Math.ceil(profit.breakEvenRoas! * 100) / 100).toFixed(2)}.
              {profit.ordersToCoverFee ? ` The agency fee needs about ${profit.ordersToCoverFee.toLocaleString("en-IN")} orders a month on top, before ad costs.` : ""}
            </p>
            <div className="mt-6"><OrderStrip economics={parsed.value} profit={profit} /></div>
          </>
        )}
      </section>

      <form action={action} className="panel mt-6 p-6">
        <input type="hidden" name="clientId" value={clientId} />
        <fieldset disabled={!canEdit} className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="subtitle mb-4">One average order</legend>
          {FIELDS.map((f) => (
            <div key={f.id}>
              <label htmlFor={`${clientId}-${f.id}`} className="label">{f.label} ({f.unit})</label>
              <input id={`${clientId}-${f.id}`} name={f.id} inputMode="decimal" required autoComplete="off" value={text[f.id]} aria-describedby={`${clientId}-${f.id}-hint`}
                onChange={(e) => setText({ ...text, [f.id]: e.target.value })} className="field tabular-nums" />
              <p id={`${clientId}-${f.id}-hint`} className="hint">{f.hint}</p>
            </div>
          ))}
        </fieldset>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          {canEdit ? <button type="submit" disabled={pending} className="btn">{pending ? "Saving…" : "Save numbers"}</button> : <p className="quiet">Only an owner or manager can change these.</p>}
          <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-[var(--bad)]" : "text-[var(--good)]"}`}>
            {changed && state.status !== "error" ? "" : state.message}
          </p>
        </div>
        <p className="hint mt-4">Assumes returned goods can be sold again.</p>
      </form>
    </div>
  );
}
