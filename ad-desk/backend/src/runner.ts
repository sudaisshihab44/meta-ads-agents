import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { clients, runs, type Run, type RunStep } from "./db.ts";
import { PageError } from "./fetch-page.ts";
import { ModelError, chat, type Message } from "./models.ts";
import { redact } from "./personal.ts";
import { finalCheck, type Client, type Context, type ModelStep, type Output, type Workflow } from "./workflows.ts";

const active = new Map<string, { run: Run; stop: AbortController }>();

// At most three model calls at once, across all runs.
let free = 3;
const queue: (() => void)[] = [];
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (free > 0) free--; else await new Promise<void>((go) => queue.push(go));
  try { return await work(); } finally { const next = queue.shift(); if (next) next(); else free++; }
}

export function parseJson(text: string): unknown {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("The reply had no JSON object.");
  return JSON.parse(text.slice(start, end + 1));
}

const plain = (e: unknown) => (e instanceof ZodError ? e.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("\n") : (e as Error).message);

async function askModel(step: ModelStep, c: Context, model: string, state: RunStep, sendPersonal = false): Promise<Output> {
  const session = randomUUID(); // one conversation, kept for the retry
  const messages: Message[] = [{ role: "system", content: step.system(c) }, { role: "user", content: sendPersonal ? step.prompt(c) : redact(step.prompt(c)) }];
  state.tokens = { input: 0, output: 0 };
  for (let attempt = 1; ; attempt++) {
    const { text, usage } = await chat({ model, session, messages, signal: c.signal, json: !!step.parse, onText: step.parse ? undefined : (t) => { state.partial = t; } });
    state.tokens.input += usage.input; state.tokens.output += usage.output;
    if (!step.parse) return { markdown: text };
    try { return step.parse(parseJson(text), c, attempt === 2); } catch (e) {
      if (attempt === 2) throw new ModelError("The model's answer was not in the right form, even after a second try. Run it again, or pick another model.");
      messages.push({ role: "assistant", content: text }, { role: "user", content: `That reply could not be used.\n${plain(e)}\nReply again with the corrected JSON object only.` });
    }
  }
}

export function startRun(w: Workflow, client: Client, input: Record<string, any>, model: string, by: { id: string; name: string }, sendPersonal: boolean): Run {
  const run: Run = {
    id: randomUUID(), clientId: client.id, clientName: client.name, workflow: w.id, workflowName: w.name, model, status: "running", input, by, sendPersonal, created: new Date().toISOString(),
    steps: w.stages.flatMap((stage, i) => stage.map((s) => ({ id: s.id, label: s.label, uses: s.id === "review" && w.id === "deep" ? String(input.skill) : s.uses, stage: i, status: "waiting" as const }))),
  };
  const stop = new AbortController();
  active.set(run.id, { run, stop });
  runs.add(run);
  void work(w, client, run, stop);
  return run;
}

async function work(w: Workflow, client: Client, run: Run, stop: AbortController) {
  const context: Context = { client, input: run.input, outputs: {}, today: new Date().toISOString().slice(0, 10), signal: stop.signal };
  try {
    for (const stage of w.stages) {
      // Every step in a stage finishes, so one failure does not throw away the others' paid work.
      const results = await Promise.allSettled(stage.map(async (step) => {
        const state = run.steps.find((s) => s.id === step.id)!;
        const go = async () => {
          stop.signal.throwIfAborted();
          const began = Date.now();
          state.status = "running"; runs.save(run);
          try {
            state.output = step.kind === "code" ? await step.run(context) : await askModel(step, context, run.model, state, run.sendPersonal);
            context.outputs[step.id] = state.output;
            state.status = "done";
          } catch (e) {
            state.status = stop.signal.aborted ? "stopped" : "failed";
            if (!stop.signal.aborted) state.error = explain(e);
            throw e;
          } finally { state.ms = Date.now() - began; delete state.partial; runs.save(run); }
        };
        return step.kind === "code" ? go() : slot(go);
      }));
      const bad = results.find((r) => r.status === "rejected");
      if (bad) throw bad.reason;
    }
    if (w.id === "onboard") {
      const now = clients.get(client.id); // the client may have been edited meanwhile
      if (now) clients.save({ ...now, brandProfile: context.outputs.brand.markdown });
    }
    run.status = "done";
  } catch (e) {
    run.status = stop.signal.aborted ? "stopped" : "failed";
    if (!stop.signal.aborted) run.error = explain(e);
    for (const s of run.steps) if (s.status === "waiting") s.status = "stopped";
  } finally {
    run.finished = new Date().toISOString();
    runs.save(run);
    active.delete(run.id);
  }
}

// An optional second look at a finished run by another model. Whatever happens to it, the run stays done.
export function startCheck(run: Run, client: Client, model: string) {
  const steps = run.steps.filter((s) => s.id !== "check");
  const state: RunStep = { id: "check", label: "Final check", uses: model, stage: Math.max(...steps.map((s) => s.stage)) + 1, status: "waiting" };
  const step = finalCheck(steps.filter((s) => s.output).map((s) => ({ label: s.label, markdown: s.output!.markdown, calculated: s.uses === "Built in" && !s.tokens })));
  const stop = new AbortController();
  const live: Run = { ...run, status: "running", steps: [...steps, state] };
  active.set(run.id, { run: live, stop });
  runs.save(live);
  const context: Context = { client, input: run.input, outputs: {}, today: new Date().toISOString().slice(0, 10), signal: stop.signal };
  void slot(async () => {
    stop.signal.throwIfAborted();
    const began = Date.now();
    state.status = "running"; runs.save(live);
    try { state.output = await askModel(step, context, model, state, run.sendPersonal); state.status = "done"; } finally { state.ms = Date.now() - began; }
  }).catch((e) => {
    state.status = stop.signal.aborted ? "stopped" : "failed";
    state.error = stop.signal.aborted ? "The check was stopped. The results above it are unchanged." : `${explain(e)} The results above it are unchanged.`;
  }).finally(() => { delete state.partial; live.status = "done"; runs.save(live); active.delete(run.id); });
}

function explain(e: unknown): string {
  if (e instanceof ModelError || e instanceof PageError) return e.message;
  console.error("run failed:", e);
  return "Something went wrong in the app. The details are in the backend window.";
}

export const readRun = (id: string): Run | null => active.get(id)?.run ?? runs.get(id);
export const stopRun = (id: string) => active.get(id)?.stop.abort();
export const stopUser = (userId: string) => { for (const { run, stop } of active.values()) if (run.by?.id === userId) stop.abort(); };
export const stopClient = (clientId: string) => { for (const { run, stop } of active.values()) if (run.clientId === clientId) stop.abort(); };
