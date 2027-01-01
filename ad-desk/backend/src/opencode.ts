import { config } from "./config.ts";

// The only file that talks to OpenCode. Uses the chat-completions format.
export class ModelError extends Error {}

export interface Message { role: "system" | "user" | "assistant"; content: string }
export interface Usage { input: number; output: number }
export interface ModelInfo { id: string; name: string; recommended: boolean; maxOutput: number; provider: "opencode" | "claude" }

const headers = (session?: string) => ({
  "content-type": "application/json",
  "user-agent": "ad-desk/1.0",
  authorization: `Bearer ${config.key}`,
  ...(session ? { "x-opencode-session": session } : {}),
});

function needKey() {
  if (!config.key) throw new ModelError("No OpenCode key is set. Add OPENCODE_API_KEY to backend/.env, then restart.");
}

async function problem(res: Response): Promise<ModelError> {
  const text = await res.text().catch(() => "");
  let detail = "";
  try { const body = JSON.parse(text); detail = String(body?.error?.message ?? ""); } catch { /* not JSON */ }
  const extra = detail ? ` OpenCode said: "${detail.slice(0, 240)}"` : "";
  if (res.status === 401) return new ModelError(`OpenCode did not accept the key. Check OPENCODE_API_KEY in backend/.env, then restart.${extra}`);
  if (res.status === 402) return new ModelError(`Your OpenCode balance is used up.${extra}`);
  if (res.status === 403) return new ModelError(`This key cannot use the chosen model or plan.${extra}`);
  if (res.status === 404) return new ModelError(`OpenCode does not have that model. Pick another.${extra}`);
  if (res.status === 429) return new ModelError(`OpenCode's usage limit was reached. Wait for it to reset, or pick another model.${extra}`);
  return new ModelError(`OpenCode returned an error (${res.status}).${extra}`);
}

let modelCache: { at: number; list: ModelInfo[] } | null = null;
const RECOMMENDED = new Set(["glm-5.3", "glm-5.3-flash"]);

// Only models this client can call, and none that train on what you send.
export async function listOpenCode(): Promise<ModelInfo[]> {
  if (modelCache && Date.now() - modelCache.at < 600_000) return modelCache.list;
  const res = await fetch(config.modelsUrl, { headers: { "user-agent": "ad-desk/1.0" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw await problem(res);
  const body = (await res.json()) as { data: any[] };
  const list = body.data
    .filter((m) => m.type === "chat" && m.api?.["chat-completions"] && m.capabilities?.structured_output === true && m.go?.training !== true)
    .map((m) => ({ id: String(m.id), name: String(m.name ?? m.id), recommended: RECOMMENDED.has(m.id), maxOutput: Number(m.limit?.output) || 32_000, provider: "opencode" as const }))
    .sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.name.localeCompare(b.name));
  modelCache = { at: Date.now(), list };
  return list;
}

export async function checkOpenCode(): Promise<unknown> {
  needKey();
  if (!config.usageUrl) return { usage: null };
  const res = await fetch(config.usageUrl, { headers: headers(), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw await problem(res);
  return res.json();
}

export interface ChatArgs {
  model: string; session: string; messages: Message[]; signal: AbortSignal;
  json?: boolean; maxTokens?: number; onText?: (soFar: string) => void;
}

const IDLE_MS = 180_000;
// Thinking counts towards this limit, and GLM-5.3 can think for over 30,000 tokens on one audit step.
const MAX_TOKENS = 100_000;
const room = (model: string) => Math.min(MAX_TOKENS, modelCache?.list.find((m) => m.id === model)?.maxOutput ?? 32_000);

export async function chatOpenCode(a: ChatArgs): Promise<{ text: string; usage: Usage }> {
  needKey();
  // Stops a call that goes quiet, however long the whole answer takes.
  const idle = new AbortController();
  let timer = setTimeout(() => idle.abort(), IDLE_MS);
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => idle.abort(), IDLE_MS); };
  const signal = AbortSignal.any([a.signal, idle.signal]);
  try {
    const res = await fetch(config.chatUrl, {
      method: "POST", headers: headers(a.session), signal,
      body: JSON.stringify({
        model: a.model, messages: a.messages, max_tokens: a.maxTokens ?? room(a.model),
        stream: true, stream_options: { include_usage: true },
        ...(a.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok || !res.body) throw await problem(res);
    let text = "", finish = "", rest = "";
    const usage: Usage = { input: 0, output: 0 };
    const read = (line: string) => {
      if (!line.startsWith("data:")) return;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") return;
      let e: any;
      try { e = JSON.parse(raw); } catch { return; }
      if (e.error) throw new ModelError(`OpenCode stopped the answer: ${String(e.error.message ?? "unknown reason").slice(0, 240)}`);
      const choice = e.choices?.[0];
      if (choice?.delta?.content) { text += choice.delta.content; a.onText?.(text); }
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (e.usage) { usage.input = e.usage.prompt_tokens ?? 0; usage.output = e.usage.completion_tokens ?? 0; }
    };
    for await (const part of res.body.pipeThrough(new TextDecoderStream())) {
      alive();
      const lines = (rest + part).split("\n");
      rest = lines.pop()!;
      lines.forEach(read);
    }
    read(rest);
    if (finish === "length") throw new ModelError("The answer was cut off because it was too long. Give less data, or pick another model.");
    if (!finish) throw new ModelError("The connection to OpenCode dropped before the answer finished. Run it again.");
    if (!text.trim()) throw new ModelError("The model returned an empty answer. Run it again, or pick another model.");
    return { text, usage };
  } catch (error) {
    if (error instanceof ModelError || a.signal.aborted) throw error;
    if (idle.signal.aborted) throw new ModelError("OpenCode went quiet for three minutes. Run it again.");
    throw new ModelError("OpenCode could not be reached. Check the internet connection, then run it again.");
  } finally { clearTimeout(timer); }
}
