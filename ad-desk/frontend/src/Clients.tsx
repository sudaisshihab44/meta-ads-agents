import { useEffect, useState, type FormEvent } from "react";
import { api, go, money, type Client, type Economics, type Profit, type Setup } from "./api.ts";
import { Report } from "./Runs.tsx";

const TEXT = [["product", "What they sell", "Products, prices and what makes them different."], ["audience", "Who buys it", ""], ["offer", "Current offer", "Delivery, returns, discounts and guarantees that are true today."], ["voice", "Tone of voice", "For example: warm, plain, a little playful."], ["notes", "Anything else agents should know", ""]] as const;
const COSTS: [keyof Economics, string, string][] = [["orderValue", "Average order value", ""], ["marginPct", "Profit margin on goods (%)", "After the cost of the goods, before delivery and ads."], ["delivery", "Delivery and payment cost per order", ""], ["returnPct", "Orders returned or refused (%)", ""], ["returnCost", "Extra cost of each return", ""], ["adTaxPct", "Tax on ads you can't claim back (%)", ""], ["agencyFee", "Agency fee per month", ""]];
const INDUSTRY: Record<string, string> = { ecommerce: "Online shop", saas: "Software", "local-service": "Local service", "b2b-enterprise": "B2B", "info-products": "Courses and info products", "mobile-app": "Mobile app", "real-estate": "Property", healthcare: "Healthcare", finance: "Finance", agency: "Agency", generic: "Other" };

export function ClientForm({ admin, setup, client, onSaved, onDeleted }: { admin: boolean; setup: Setup; client: Client | null; onSaved: (c: Client) => void; onDeleted?: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => ({ name: "", website: "", country: "", currency: "INR", industry: "ecommerce", product: "", audience: "", offer: "", voice: "", notes: "", ...(client as any) }));
  const [costs, setCosts] = useState<Record<string, string>>(() => Object.fromEntries(COSTS.map(([k]) => [k, client?.economics ? String(client.economics[k]) : ""])));
  const [profit, setProfit] = useState<Profit | null>(client?.profit ?? null);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const some = COSTS.some(([k]) => costs[k] !== ""), full = COSTS.every(([k]) => costs[k] !== "");
  const numbers = JSON.stringify(costs);
  useEffect(() => {
    if (!full) { setProfit(null); return; }
    const stop = new AbortController();
    const t = setTimeout(() => { api<Profit>("POST", "/profit", costs, stop.signal).then(setProfit).catch(() => { if (!stop.signal.aborted) setProfit(null); }); }, 250);
    return () => { clearTimeout(t); stop.abort(); };
  }, [numbers]);
  const set = (k: string, x: string) => { setV((o) => ({ ...o, [k]: x })); setNote(null); };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (some && !full) { setNote({ bad: true, text: "Fill in every cost, using 0 where there is none, or clear them all." }); return; }
    setBusy(true); setNote(null);
    try {
      const c = await api<Client>(client ? "PUT" : "POST", client ? `/clients/${client.id}` : "/clients", { ...v, economics: full ? costs : null });
      onSaved(c);
      if (client) setNote({ bad: false, text: "Saved." }); else go("/");
    } catch (x) { setNote({ bad: true, text: (x as Error).message }); }
    setBusy(false);
  }
  const field = (k: string, label: string, extra: object = {}) => <div className="field"><label htmlFor={k}>{label}</label><input id={k} value={v[k]} onChange={(e) => set(k, e.target.value)} {...extra} /></div>;
  const cur = /^[a-z]{3}$/i.test(v.currency) ? v.currency.toUpperCase() : "INR";

  return (
    <>
      <h1>{client ? client.name : "Add a client"}</h1>
      <p className="lead">Agents only know what you write here and what you paste into a run. Email addresses and phone numbers here are hidden from the AI.</p>
      <form onSubmit={save} className="form wide">
        <div className="grid">
          {field("name", "Name", { required: true, maxLength: 120 })}
          {field("website", "Website", { maxLength: 500 })}
          <div className="field"><label htmlFor="industry">Type of business</label><select id="industry" value={v.industry} onChange={(e) => set("industry", e.target.value)}>{setup.industries.map((i) => <option key={i} value={i}>{INDUSTRY[i] ?? i}</option>)}</select></div>
          {field("country", "Country they sell in", { maxLength: 80 })}
        </div>
        {TEXT.map(([k, label, hint]) => <div className="field" key={k}><label htmlFor={k}>{label}</label>{hint && <p className="hint" id={`${k}-h`}>{hint}</p>}<textarea id={k} rows={3} maxLength={3000} aria-describedby={hint ? `${k}-h` : undefined} value={v[k]} onChange={(e) => set(k, e.target.value)} /></div>)}
        <section className="costs">
          <div>
            <h2>What can an order afford?</h2>
            <p className="hint">Optional, but agents give better budget advice with it.</p>
            {field("currency", "Currency code", { required: true, maxLength: 3, pattern: "[A-Za-z]{3}" })}
            {COSTS.map(([k, label, hint]) => <div className="field" key={k}><label htmlFor={k}>{label}</label>{hint && <p className="hint">{hint}</p>}<input id={k} type="number" min={0} step="any" max={k.endsWith("Pct") ? 100 : undefined} value={costs[k]} onChange={(e) => { setCosts((o) => ({ ...o, [k]: e.target.value })); setNote(null); }} /></div>)}
          </div>
          <div className="answer" aria-live="polite">
            {!profit ? <p>Fill in all the costs to see the most you can spend on ads for each order.</p> : profit.breakEvenCpa === null ? <><h3>Ads can't make money at these numbers</h3><p>Each order leaves {money(profit.contribution, cur)} before ads. Raise the price or cut costs first.</p></> : <>
              <p>Most you can spend on ads per order</p><p className="big">{money(profit.breakEvenCpa, cur)}</p>
              <dl><dt>Left per order before ads</dt><dd>{money(profit.contribution, cur)}</dd><dt>Sales needed per 1 spent on ads (ROAS)</dt><dd>{profit.breakEvenRoas}</dd><dt>Orders a month to cover the agency fee</dt><dd>{profit.ordersToCoverFee}</dd></dl>
              <p>At exactly this cost you break even. Aim lower to make a profit.</p></>}
          </div>
        </section>
        {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "problem" : "good"}>{note.text}</p>}
        <div className="actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : client ? "Save client" : "Add client"}</button>
          {client && admin && <button type="button" className="text-btn danger" onClick={() => { if (confirm(`Delete ${client.name} and all its runs? This can't be undone.`)) api("DELETE", `/clients/${client.id}`).then(() => { onDeleted?.(); go("/"); }).catch((e) => setNote({ bad: true, text: e.message })); }}>Delete client</button>}</div>
      </form>
      {client?.brandProfile && <section className="profile"><h2>Brand profile, from Onboard</h2><Report text={client.brandProfile} /></section>}
    </>
  );
}
