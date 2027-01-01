import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.ts";
import { ModelError, type ChatArgs, type ModelInfo, type Usage } from "./opencode.ts";

// The only file that talks to Anthropic. Used for models whose name starts with "claude-".
export const CLAUDE_MODELS: ModelInfo[] = [
  { id: "claude-opus-5-6", name: "Claude Opus 5.6", recommended: true, maxOutput: 128_000, provider: "claude" },
  { id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", recommended: false, maxOutput: 128_000, provider: "claude" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", recommended: false, maxOutput: 128_000, provider: "claude" },
];
const MAX_TOKENS = 64_000;
const LIMIT_MS = 15 * 60_000;

function client() {
  if (!config.claudeKey) throw new ModelError("No Claude API key is set. Add ANTHROPIC_API_KEY to backend/.env, then restart.");
  // Everything is given here, so settings left in the computer's environment cannot redirect the key.
  return new Anthropic({ apiKey: config.claudeKey, authToken: null, baseURL: config.claudeUrl });
}

function problem(e: unknown): ModelError {
  if (e instanceof Anthropic.AuthenticationError) return new ModelError("Claude did not accept the key. Check ANTHROPIC_API_KEY in backend/.env, then restart.");
  if (e instanceof Anthropic.PermissionDeniedError) return new ModelError("This Claude key cannot use the chosen model.");
  if (e instanceof Anthropic.NotFoundError) return new ModelError("Claude does not have that model. Pick another.");
  if (e instanceof Anthropic.RateLimitError) return new ModelError("Claude's usage limit was reached. Wait a few minutes, or pick another model.");
  if (e instanceof Anthropic.APIConnectionError) return new ModelError("Claude could not be reached. Check the internet connection, then run it again.");
  if (e instanceof Anthropic.APIError) {
    if (e.status === 402 || e.type === "billing_error" || /credit balance/i.test(e.message)) return new ModelError("Your Claude API account has no credit left. Add credit in the Claude Console.");
    return new ModelError(`Claude returned an error (${e.status ?? "no code"}). It said: "${e.message.slice(0, 240)}"`);
  }
  return new ModelError("Claude's answer could not be read. Run it again.");
}

export async function checkClaude(): Promise<void> {
  const c = client();
  try { await c.models.list({ limit: 1 }, { timeout: 15_000, maxRetries: 0 }); } catch (e) { throw problem(e); }
}

export async function chatClaude(a: ChatArgs): Promise<{ text: string; usage: Usage }> {
  const c = client();
  const late = AbortSignal.timeout(LIMIT_MS);
  const signal = AbortSignal.any([a.signal, late]);
  const system = a.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const messages = a.messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  try {
    const stream = c.beta.messages.stream({
      model: a.model, max_tokens: a.maxTokens ?? MAX_TOKENS, system, messages, output_config: { effort: "medium" },
      // Lets another Claude model answer if a safety filter wrongly declines an ordinary ads question. Haiku has no such stand-in.
      ...(a.model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    }, { signal });
    let text = "";
    stream.on("text", (part) => { text += part; a.onText?.(text); });
    const done = await stream.finalMessage();
    if (done.stop_reason === "refusal") throw new ModelError("Claude declined to answer this. Reword the request, or pick another model.");
    if (done.stop_reason === "max_tokens") throw new ModelError("The answer was cut off because it was too long. Give less data, or pick another model.");
    if (!text.trim()) throw new ModelError("The model returned an empty answer. Run it again, or pick another model.");
    const u = done.usage;
    return { text, usage: { input: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), output: u.output_tokens } };
  } catch (e) {
    if (e instanceof ModelError || a.signal.aborted) throw e;
    if (late.aborted) throw new ModelError("Claude took longer than 15 minutes. Run it again with less data.");
    throw problem(e);
  }
}
