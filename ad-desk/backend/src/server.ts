import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { Refused, canSee, changePassword, currentUser, firstAdmin, hashPassword, newUser, setupCode, signIn, signOut, temporaryPassword, useAi } from "./auth.ts";
import { profit } from "./calc.ts";
import { config } from "./config.ts";
import { activity, clients, runs, sessions, users, type Run, type User } from "./db.ts";
import { ModelError, NO_KEY, chat, checkKey, hasKey, listModels, modelProblem } from "./models.ts";
import { findPersonal, redact, redactAll } from "./personal.ts";
import { readRun, startCheck, startRun, stopClient, stopRun, stopUser } from "./runner.ts";
import { INDUSTRIES, systemPrompt } from "./vendor.ts";
import { UNAVAILABLE, WORKFLOWS, about, data, readInput, type Client } from "./workflows.ts";

const local = ["127.0.0.1", "localhost", "::1"].includes(config.host);
const publicHost = config.publicUrl && URL.canParse(config.publicUrl) && new URL(config.publicUrl).protocol === "https:" ? new URL(config.publicUrl).host : null;
if ((config.publicUrl && !publicHost) || (!local && !publicHost)) {
  console.error("Refusing to start: to let other people in, set PUBLIC_URL to the https:// address they will use. Without https, passwords could be read on the network.");
  process.exit(1);
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", "loopback"); // believe the visitor's address only from an https server on this computer
app.get("/healthz", (_q, r) => { r.send("ok"); });

app.use((q, r, next) => {
  r.set({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" });
  if (publicHost) r.set("strict-transport-security", "max-age=31536000");
  if (q.path.startsWith("/api")) r.set("cache-control", "no-store");
  const host = q.headers.host ?? "";
  // Stops other websites reaching the app through a renamed address.
  if (host !== publicHost && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) { r.status(403).send("This app does not answer at that address."); return; }
  // Other websites cannot send JSON here without permission, which is never given.
  if (q.path.startsWith("/api") && !["GET", "HEAD"].includes(q.method) && !q.is("application/json")) { r.status(415).json({ message: "Send JSON." }); return; }
  next();
});
app.use(express.json({ limit: "1mb" }));

const no = (r: Response, status: number, message: string, more: object = {}) => { r.status(status).json({ message, ...more }); };
const text = (max: number) => z.string().trim().max(max).default("");
const num = (max: number) => z.coerce.number().min(0).max(max);
const ClientBody = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120), website: text(500), country: text(80), currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code, such as INR"),
  industry: z.enum(INDUSTRIES), product: text(3000), audience: text(3000), offer: text(3000), voice: text(1000), notes: text(5000),
  economics: z.object({ orderValue: num(1e9), marginPct: num(100), delivery: num(1e9), returnPct: num(100), returnCost: num(1e9), adTaxPct: num(100), agencyFee: num(1e9) }).nullable(),
});
const view = (c: Client) => ({ ...c, profit: c.economics && profit(c.economics) });

// ---- Signing in. Only these answer people who are not signed in. ----
const shown = (u: User) => ({ id: u.id, name: u.name, username: u.username, role: u.role, mustChange: u.mustChange, dailyLimit: u.dailyLimit, usedToday: activity.usedToday(u.id) });
const ask = <T>(schema: z.ZodType<T>, body: unknown): T => { const b = schema.safeParse(body); if (!b.success) throw new Refused(400, `${b.error.issues[0].message}.`); return b.data; };
const PersonName = z.string({ error: "Enter a name" }).trim().min(1, "Enter a name").max(80, "Use a shorter name");
const Username = z.string({ error: "Enter a username" }).trim().toLowerCase().regex(/^[a-z0-9._@+-]{3,80}$/, "Use 3 to 80 letters, numbers or . _ @ + - for the username");
const Secret = z.string({ error: "Enter a password" }).min(1, "Enter a password").max(200, "Use at most 200 characters");

app.get("/api/session", (q, r) => { const u = currentUser(q); r.json({ user: u && shown(u), needsSetup: users.count() === 0, needsCode: !!setupCode }); });
app.post("/api/first-admin", async (q, r) => { await firstAdmin(q, r, ask(z.object({ name: PersonName, username: Username, password: Secret, code: z.string().max(40).default("") }), q.body)); r.status(201).json({}); });
app.post("/api/login", async (q, r) => { const b = ask(z.object({ username: z.string().max(80), password: Secret }), q.body); await signIn(q, r, b.username, b.password); r.json({}); });
app.post("/api/logout", (q, r) => { signOut(q, r); r.json({}); });

// ---- Everything below needs a signed-in person. ----
const me = (r: Response) => r.locals.user as User;
app.use("/api", (q, r, next) => {
  const u = currentUser(q);
  if (!u) return no(r, 401, "Sign in to continue.");
  if (u.mustChange && q.path !== "/password") return no(r, 403, "Choose your own password first.");
  r.locals.user = u;
  next();
});
app.post("/api/password", async (q, r) => { const b = ask(z.object({ current: Secret, next: Secret }), q.body); await changePassword(q, r, me(r), b.current, b.next); r.json({}); });

const adminOnly = (_q: Request, r: Response, next: NextFunction) => { if (me(r).role === "admin") next(); else no(r, 403, "Only an admin can do that."); };
// A client someone may not see looks the same as one that does not exist.
const clientFor = (r: Response, id: string): Client => { const c = canSee(me(r), id) ? clients.get(id) : null; if (!c) throw new Refused(404, "That client was not found."); return c; };
const runFor = (r: Response, id: string): Run => { const run = readRun(id); if (!run || !canSee(me(r), run.clientId)) throw new Refused(404, "That run was not found."); return run; };

// ---- People and activity ----
const Person = z.object({ name: PersonName, role: z.enum(["admin", "member"]), clients: z.array(z.string().max(60)).max(1000), dailyLimit: z.coerce.number("Enter a daily limit").int("Use a whole number for the daily limit").min(0, "The daily limit can't be below 0").max(1000, "The daily limit can't be above 1000") });
const listed = (u: User) => ({ ...shown(u), active: u.active, clients: u.clients, created: u.created });
const describe = (u: User) => `${u.role}, ${u.active ? "active" : "switched off"}, ${u.dailyLimit} AI uses a day, ${u.role === "admin" ? "all clients" : `clients: ${u.clients.map((id) => clients.get(id)?.name).filter(Boolean).join(", ") || "none"}`}`;
app.get("/api/users", adminOnly, (_q, r) => { r.json(users.all().map(listed)); });
app.post("/api/users", adminOnly, async (q, r) => {
  const b = ask(Person.extend({ username: Username }), q.body);
  const password = temporaryPassword(), hash = await hashPassword(password);
  if (users.find(b.username)) throw new Refused(409, "Someone already has that username.");
  const u = users.add(newUser({ ...b, clients: b.clients.filter((id) => clients.get(id)) }, true), hash);
  activity.add(me(r), "Added a person", null, `${u.name} (${u.username}): ${describe(u)}`);
  r.status(201).json({ user: listed(u), password });
});
const personFor = (id: string) => { const u = users.get(id); if (!u) throw new Refused(404, "That person was not found."); return u; };
app.put("/api/users/:id", adminOnly, (q, r) => {
  const b = ask(Person.extend({ active: z.boolean() }), q.body), old = personFor(String(q.params.id));
  if (old.role === "admin" && old.active && (b.role !== "admin" || !b.active) && users.all().filter((u) => u.role === "admin" && u.active).length === 1) throw new Refused(409, "This is the only admin. Make someone else an admin first.");
  const u = users.save({ ...old, ...b, clients: b.clients.filter((id) => clients.get(id)) });
  if (!u.active) { sessions.removeUser(u.id); stopUser(u.id); }
  activity.add(me(r), "Changed a person", null, `${u.name} (${u.username}): ${describe(u)}`);
  r.json(listed(u));
});
app.post("/api/users/:id/reset", adminOnly, async (q, r) => {
  const id = String(q.params.id); personFor(id);
  const password = temporaryPassword(), hash = await hashPassword(password);
  const u = users.save({ ...personFor(id), mustChange: true });
  users.setPassword(id, hash); sessions.removeUser(id);
  activity.add(me(r), "Reset a password", null, `${u.name} (${u.username})`);
  r.json({ user: listed(u), password });
});
app.get("/api/activity", adminOnly, (q, r) => { r.json(activity.page(Number(q.query.before) || Number.MAX_SAFE_INTEGER)); });

app.get("/api/setup", (_q, r) => {
  r.json({ hasKey: hasKey(), keys: { opencode: !!config.key, claude: !!config.claudeKey }, plan: config.plan, model: config.model, checkModel: config.checkModel, industries: INDUSTRIES, unavailable: UNAVAILABLE,
    workflows: WORKFLOWS.map((w) => ({ id: w.id, name: w.name, result: w.result, about: w.about, fields: w.fields, steps: w.stages.map((s) => s.map(({ label, uses }) => ({ label, uses }))) })) });
});
app.get("/api/models", async (_q, r) => { r.json(await listModels()); });
app.post("/api/check-key", adminOnly, async (q, r) => { r.json(await checkKey(ask(z.object({ provider: z.enum(["opencode", "claude"]) }), q.body).provider)); });
app.post("/api/profit", (q, r) => {
  const e = ClientBody.shape.economics.safeParse(q.body);
  if (!e.success || !e.data) return no(r, 400, "Fill in every cost with a number.");
  r.json(profit(e.data));
});

// ---- Clients ----
app.get("/api/clients", (_q, r) => { r.json(clients.all().filter((c) => canSee(me(r), c.id)).map(view)); });
app.post("/api/clients", adminOnly, (q, r) => {
  const c = clients.save({ ...ask(ClientBody, q.body), id: randomUUID(), brandProfile: null });
  activity.add(me(r), "Added a client", c);
  r.status(201).json(view(c));
});
app.put("/api/clients/:id", (q, r) => {
  const old = clientFor(r, String(q.params.id));
  const c = clients.save({ ...old, ...ask(ClientBody, q.body) });
  activity.add(me(r), "Changed client details", c);
  r.json(view(c));
});
app.delete("/api/clients/:id", adminOnly, (q, r) => { const c = clientFor(r, String(q.params.id)); stopClient(c.id); clients.remove(c.id); activity.add(me(r), "Deleted a client and its runs", c); r.json({}); });

// ---- Runs ----
// Asks before contact details typed into a form go to an AI service.
const Personal = z.enum(["remove", "send"]).optional();
function personalCheck(r: Response, typed: unknown, choice: "remove" | "send" | undefined): boolean {
  const found = choice ? [] : findPersonal(typed);
  if (found.length) no(r, 409, "This looks like it has personal details in it.", { personal: found });
  return found.length === 0;
}

app.get("/api/runs", (q, r) => {
  const one = typeof q.query.client === "string" ? q.query.client : undefined;
  const list = one ? runs.list(clientFor(r, one).id) : me(r).role === "admin" ? runs.list() : me(r).clients.flatMap((id) => runs.list(id)).sort((a, b) => b.created.localeCompare(a.created)).slice(0, 200);
  r.json(list.map(({ input: _i, steps, ...run }) => ({ ...run, steps: steps.map(({ output: _o, ...s }) => s) })));
});
app.get("/api/runs/:id", (q, r) => { r.json(runFor(r, q.params.id)); });
app.post("/api/runs", async (q, r) => {
  const b = z.object({ clientId: z.string(), workflow: z.string(), model: z.string().optional(), input: z.record(z.string(), z.unknown()), personal: Personal }).safeParse(q.body);
  const w = b.success && WORKFLOWS.find((x) => x.id === b.data.workflow);
  if (!b.success || !w) return no(r, 400, "Choose a client and a workflow.");
  const read = readInput(w, b.data.input, clientFor(r, b.data.clientId));
  if ("problem" in read) return no(r, 400, read.problem);
  if (!hasKey()) return no(r, 503, NO_KEY);
  const model = b.data.model || config.model, problem = await modelProblem(model);
  if (problem) return no(r, 400, problem);
  if (!personalCheck(r, read.input, b.data.personal)) return;
  const client = clientFor(r, b.data.clientId), send = b.data.personal === "send";
  useAi(me(r), "Started a run", client, `${w.name}, ${model}${send ? ", personal details sent" : ""}`);
  r.status(201).json({ id: startRun(w, client, send ? read.input : redactAll(read.input), model, { id: me(r).id, name: me(r).name }, send).id });
});
app.post("/api/runs/:id/check", async (q, r) => {
  const { model = config.checkModel } = ask(z.object({ model: z.string().optional() }), q.body);
  runFor(r, q.params.id);
  if (!hasKey()) return no(r, 503, NO_KEY);
  const problem = await modelProblem(model);
  if (problem) return no(r, 400, problem);
  const run = runFor(r, q.params.id), client = clientFor(r, run.clientId);
  if (run.status !== "done") return no(r, 409, "Only a finished run can be checked.");
  useAi(me(r), "Started a final check", client, `${run.workflowName}, ${model}`);
  startCheck(run, client, model);
  r.status(202).json({});
});
app.post("/api/runs/:id/stop", (q, r) => {
  const run = runFor(r, q.params.id);
  if (run.status === "running") { stopRun(run.id); activity.add(me(r), "Stopped a run", { id: run.clientId, name: run.clientName }, run.workflowName); }
  r.json({});
});
app.delete("/api/runs/:id", (q, r) => {
  const run = runFor(r, q.params.id);
  if (me(r).role !== "admin" && run.by?.id !== me(r).id) return no(r, 403, "Only an admin or the person who started this run can delete it.");
  stopRun(run.id); runs.remove(run.id);
  activity.add(me(r), "Deleted a run", { id: run.clientId, name: run.clientName }, `${run.workflowName} from ${run.created.slice(0, 10)}`);
  r.json({});
});

const ASK = `You are an ads adviser. Answer questions about one client's Meta ads from the saved facts and past reports. Put the answer first and stay under 200 words unless asked for more. Fewer than 20 purchases is too few to be sure, so say so.`;
app.post("/api/ask", async (q, r) => {
  const b = z.object({ clientId: z.string(), session: z.uuid(), model: z.string().optional(), personal: Personal, turns: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(30_000) })).min(1).max(21) }).safeParse(q.body);
  if (!b.success || b.data.turns.at(-1)!.role !== "user") return no(r, 400, "Choose a client and type a question.");
  clientFor(r, b.data.clientId);
  if (!hasKey()) return no(r, 503, NO_KEY);
  const model = b.data.model || config.model, problem = await modelProblem(model);
  if (problem) return no(r, 400, problem);
  const last = b.data.turns.at(-1)!;
  if (!personalCheck(r, last.content, b.data.personal)) return;
  const client = clientFor(r, b.data.clientId), send = b.data.personal === "send";
  useAi(me(r), "Asked a question", client, `${model}${send ? ", personal details sent" : ""}`);
  // The newest finished run of each workflow, last step only, to keep the cost down.
  const seen = new Set<string>();
  const past = runs.list(client.id).filter((x) => x.status === "done" && !seen.has(x.workflow) && seen.add(x.workflow)).map((x) => data(`${x.workflowName} report, ${x.created.slice(0, 10)}`, x.steps.filter((s) => s.id !== "check").at(-1)?.output?.markdown.slice(0, 8000) ?? ""));
  const stop = new AbortController();
  r.on("close", () => { if (!r.writableFinished) stop.abort(); });
  // Saved facts and earlier messages never carry contact details. Only the new question can, when the person chose to send it.
  const turns = b.data.turns.map((t) => (send && t === last ? t : { ...t, content: redact(t.content) }));
  const { text: answer } = await chat({ model, session: b.data.session, signal: stop.signal, maxTokens: 32_000, messages: [{ role: "system", content: [systemPrompt("none", ASK), redact([about(client), ...past].join("\n\n"))].join("\n\n") }, ...turns] });
  r.json({ answer });
});

app.use("/api", (_q, r) => no(r, 404, "Not found."));
if (fs.existsSync(config.webDir)) {
  app.use(express.static(config.webDir));
  app.use((_q, r) => { r.sendFile(path.join(config.webDir, "index.html")); });
}
app.use((e: any, _q: Request, r: Response, _n: NextFunction) => {
  if (r.headersSent || r.destroyed) return;
  if (e instanceof Refused) return no(r, e.status, e.message);
  if (e instanceof ModelError) return no(r, 502, e.message);
  if (e?.status === 413) return no(r, 413, "That is too much data. Use a shorter date range.");
  if (e?.status === 400) return no(r, 400, "That request was not understood.");
  console.error(e);
  no(r, 502, "The app could not finish that. Check the internet connection and try again.");
});

app.listen(config.port, config.host, (error) => {
  if (error) { console.error(`Could not start: ${error.message}`); process.exit(1); }
  console.log(`Ad Desk backend: http://localhost:${config.port}${hasKey() ? "" : "  (no AI key yet: add one to backend/.env)"}`);
  if (setupCode) console.log(`Setup code for the first admin: ${setupCode}`);
});
