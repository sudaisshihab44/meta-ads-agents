import { useEffect, useState } from "react";
import { useLoad, type Client, type Me, type Setup } from "./api.ts";
import { Activity } from "./Activity.tsx";
import { Ask } from "./Ask.tsx";
import { ClientForm } from "./Clients.tsx";
import { People } from "./People.tsx";
import { RunList, RunPage } from "./Runs.tsx";
import { Settings } from "./Settings.tsx";
import { Home, WorkflowPage } from "./Workflows.tsx";

const route = () => location.hash.replace(/^#\/?/, "").split("/");
const saved = (k: string) => localStorage.getItem(k) ?? "";

export function App({ me, signOut }: { me: Me; signOut: () => void }) {
  const admin = me.role === "admin";
  const [path, setPath] = useState(route);
  const [clientId, pick] = useState(saved("client"));
  const [model, setModel] = useState(saved("model"));
  const [checker, setChecker] = useState(saved("checker"));
  const setup = useLoad<Setup>("/setup", () => false);
  const clients = useLoad<Client[]>("/clients");
  useEffect(() => { const f = () => { setPath(route()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  useEffect(() => { localStorage.setItem("client", clientId); }, [clientId]);
  useEffect(() => { if (model) localStorage.setItem("model", model); else localStorage.removeItem("model"); }, [model]);

  useEffect(() => { if (checker) localStorage.setItem("checker", checker); else localStorage.removeItem("checker"); }, [checker]);

  const problem = setup.error || clients.error;
  if (problem && !(setup.data && clients.data)) return <main className="alone"><h1>Ad Desk can't load</h1><p>{problem}</p><button className="btn" onClick={() => { setup.reload(); clients.reload(); }}>Try again</button></main>;
  if (!setup.data || !clients.data) return <main className="alone" aria-busy="true"><p className="quiet">Loading…</p></main>;

  const list = clients.data;
  const client = list.find((c) => c.id === clientId) ?? list[0] ?? null;
  const [page, id] = path;
  const savedClient = (c: Client) => { clients.reload(); pick(c.id); };

  let body;
  if (page === "settings") body = <Settings me={me} setup={setup.data} model={model} setModel={setModel} checker={checker} setChecker={setChecker} />;
  else if (page === "people" && admin) body = <People me={me} clients={list} />;
  else if (page === "activity" && admin) body = <Activity />;
  else if (page === "run" && id) body = <RunPage key={id} id={id} me={me} checkModel={checker || setup.data.checkModel} />;
  else if (page === "client" && id === "new" && admin) body = <ClientForm key="new" admin setup={setup.data} client={null} onSaved={savedClient} />;
  else if (!client && !admin) body = <section className="welcome"><h1>No clients yet</h1><p>An admin needs to give you a client before you can start. Ask them to add one to your account.</p></section>;
  else if (!client) body = (
    <section className="welcome">
      <h1>Add your first client</h1>
      <p>Tell Ad Desk about one business. Then run agents that plan, write, check and improve its Meta ads.</p>
      <a className="btn" href="#/client/new">Add a client</a>
    </section>
  );
  else if (page === "client") body = <ClientForm key={client.id} admin={admin} setup={setup.data} client={client} onSaved={savedClient} onDeleted={() => { pick(""); clients.reload(); }} />;
  else if (page === "runs") body = <RunList client={client} />;
  else if (page === "ask") body = <Ask key={client.id} client={client} model={model} />;
  else if (page === "workflow" && setup.data.workflows.some((w) => w.id === id)) body = <WorkflowPage key={`${id}${client.id}`} workflow={setup.data.workflows.find((w) => w.id === id)!} client={client} setup={setup.data} model={model} />;
  else body = <Home setup={setup.data} client={client} />;

  const link = (to: string, label: string, on: boolean) => <a href={`#/${to}`} aria-current={on ? "page" : undefined}>{label}</a>;
  return (
    <div className="shell">
      <header className="side">
        <a className="brand" href="#/">Ad Desk</a>
        {client && (
          <div className="picker">
            <label htmlFor="client">Client</label>
            <select id="client" value={client.id} onChange={(e) => { pick(e.target.value); if (page === "run") location.hash = "/"; }}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            {admin && <a className="add" href="#/client/new">Add a client</a>}
          </div>
        )}
        <nav aria-label="Main">
          {link("", "Workflows", !page || page === "workflow")}
          {link("runs", "Runs", page === "runs" || page === "run")}
          {link("ask", "Ask", page === "ask")}
          {client && link("client", "Client details", page === "client" && id !== "new")}
          {admin && link("people", "People", page === "people")}
          {admin && link("activity", "Activity", page === "activity")}
          {link("settings", "Settings", page === "settings")}
        </nav>
        <div className="who"><p>{me.name}<span>{admin ? "Admin" : "Member"}</span></p><button onClick={signOut}>Sign out</button></div>
        <p className="safe">Ad Desk can't change your ads. You make every change yourself in Meta Ads Manager.</p>
      </header>
      <main className="page">
        {!setup.data.hasKey && page !== "settings" && <p className="banner"><strong>No AI key yet.</strong> Agents can't run until you add one. <a href="#/settings">See how</a></p>}
        {body}
      </main>
    </div>
  );
}
