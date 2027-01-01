import { useEffect, useState, type FormEvent } from "react";
import { PersonalWarning, usePersonal } from "./Personal.tsx";
import { api, go, type Client, type Field, type Setup, type Workflow } from "./api.ts";

export function Home({ setup, client }: { setup: Setup; client: Client }) {
  return (
    <>
      <h1>What does {client.name} need?</h1>
      {!client.brandProfile && <p className="lead">Start with Onboard. It saves a brand profile that every other workflow uses.</p>}
      <ul className="flows">
        {setup.workflows.map((w) => (
          <li key={w.id}>
            <a href={`#/workflow/${w.id}`}>
              <span className="flow-name">{w.name}</span>
              <span className="flow-result">{w.result}</span>
              <span className="dots" aria-hidden="true">{w.steps.map((s, i) => <span key={i}>{s.map((_, j) => <i key={j} />)}</span>)}</span>
              <span className="quiet">{w.steps.flat().length} {w.steps.flat().length === 1 ? "step" : "steps"}</span>
            </a>
          </li>
        ))}
      </ul>
      <section className="missing">
        <h2>Not available yet</h2>
        {setup.unavailable.map((u) => <p key={u.id}><strong>{u.id}.</strong> {u.reason}</p>)}
      </section>
    </>
  );
}

type Ad = { competitor: string; text: string; started: string };
type Values = Record<string, string | Ad[]>;
const blankAd = (): Ad => ({ competitor: "", text: "", started: "" });

export function WorkflowPage({ workflow: w, client, setup, model }: { workflow: Workflow; client: Client; setup: Setup; model: string }) {
  const draft = `draft:${w.id}:${client.id}`;
  const [values, setValues] = useState<Values>(() => {
    const first = Object.fromEntries(w.fields.map((f) => [f.name, f.type === "ads" ? [blankAd()] : f.initial ?? ""]));
    try { return { ...first, ...JSON.parse(sessionStorage.getItem(draft) ?? "{}") }; } catch { return first; }
  });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const personal = usePersonal();
  useEffect(() => { try { sessionStorage.setItem(draft, JSON.stringify(values)); } catch { /* too big to keep */ } }, [values]);
  const set = (name: string, v: string | ((ads: Ad[]) => Ad[])) => { setValues((old) => ({ ...old, [name]: typeof v === "function" ? v(old[name] as Ad[]) : v })); setProblem(""); };

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setProblem("");
    try { const run = await personal.ask((choice) => api<{ id: string }>("POST", "/runs", { clientId: client.id, workflow: w.id, input: values, model: model || undefined, personal: choice })); if (run) go(`/run/${run.id}`); else setBusy(false); }
    catch (x) { setProblem((x as Error).message); setBusy(false); }
  }

  return (
    <>
      <a className="back" href="#/">All workflows</a>
      <h1>{w.name}</h1>
      <p className="lead">{w.about}</p>
      <div className="two">
        <form onSubmit={submit} className="form">
          {w.fields.map((f) => <Input key={f.name} field={f} value={values[f.name]} set={(v) => set(f.name, v)} />)}
          {problem && <p role="alert" className="problem">{problem}</p>}
          <PersonalWarning {...personal} />
          <div className="actions"><button className="btn" disabled={busy || !setup.hasKey}>{busy ? "Starting…" : `Run ${w.name}`}</button><span className="quiet">Uses {model || setup.model}</span></div>
        </form>
        <aside><h2>What will happen</h2><ol className="track">{w.steps.map((stage, i) => <li key={i}>{stage.map((s) => <div key={s.label}><strong>{s.label}</strong><span className="quiet">{s.uses}</span></div>)}</li>)}</ol></aside>
      </div>
    </>
  );
}

function Input({ field: f, value, set }: { field: Field; value: string | Ad[]; set: (v: any) => void }) {
  const id = `f-${f.name}`;
  if (f.type === "ads") return <Ads field={f} ads={value as Ad[]} set={set} />;
  const common = { id, required: f.required, "aria-describedby": f.hint ? `${id}-hint` : undefined, value: value as string, onChange: (e: { target: { value: string } }) => set(e.target.value) };
  return (
    <div className="field">
      <label htmlFor={id}>{f.label}{!f.required && f.type !== "select" && !f.initial && <span className="quiet"> (optional)</span>}</label>
      {f.hint && <p className="hint" id={`${id}-hint`}>{f.hint}</p>}
      {f.type === "select" ? <select {...common}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : f.type === "textarea" || f.type === "file" ? <textarea {...common} rows={f.type === "file" ? 8 : 4} className={f.type === "file" ? "mono" : undefined} />
        : <input {...common} type={f.type} min={f.min} max={f.max} step={f.name === "concepts" ? 1 : "any"} maxLength={f.max_length} />}
      {f.type === "file" && <label className="upload">Load a CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) set(await readCsv(file)); }} /></label>}
    </div>
  );
}

// Ads Manager exports are UTF-8 or UTF-16, depending on the option chosen.
async function readCsv(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(kind).decode(bytes);
}

function Ads({ field, ads, set }: { field: Field; ads: Ad[]; set: (change: (ads: Ad[]) => Ad[]) => void }) {
  const edit = (i: number, part: Partial<Ad>) => set((all) => all.map((a, j) => (i === j ? { ...a, ...part } : a)));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="field">
      <p className="label">{field.label}</p><p className="hint">{field.hint}</p>
      {ads.map((a, i) => (
        <fieldset key={i} className="ad">
          <legend>Ad {i + 1}</legend>
          <div className="row">
            <div><label htmlFor={`c${i}`}>Competitor</label><input id={`c${i}`} required maxLength={120} value={a.competitor} onChange={(e) => edit(i, { competitor: e.target.value })} /></div>
            <div><label htmlFor={`d${i}`}>Started running on</label><input id={`d${i}`} type="date" required max={today} value={a.started} onChange={(e) => edit(i, { started: e.target.value })} /></div>
          </div>
          <label htmlFor={`t${i}`}>Ad text</label><textarea id={`t${i}`} required rows={3} maxLength={4000} value={a.text} onChange={(e) => edit(i, { text: e.target.value })} />
          {ads.length > 1 && <button type="button" className="text-btn" onClick={() => set((all) => all.filter((_, j) => j !== i))}>Remove ad {i + 1}</button>}
        </fieldset>
      ))}
      {ads.length < 40 && <button type="button" className="btn second" onClick={() => set((all) => [...all, { ...blankAd(), competitor: all.at(-1)?.competitor ?? "" }])}>Add another ad</button>}
    </div>
  );
}
