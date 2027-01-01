import { CLAUDE_MODELS, chatClaude, checkClaude } from "./claude.ts";
import { config } from "./config.ts";
import { ModelError, chatOpenCode, checkOpenCode, listOpenCode, type ChatArgs, type ModelInfo } from "./opencode.ts";

// One front door for both services. The model's name decides which one answers.
export { ModelError, type ChatArgs, type Message } from "./opencode.ts";

const isClaude = (model: string) => model.startsWith("claude-");
export const hasKey = () => !!(config.key || config.claudeKey);
export const NO_KEY = "No AI key is set. Add OPENCODE_API_KEY or ANTHROPIC_API_KEY to backend/.env, then restart.";

export const chat = (a: ChatArgs) => (isClaude(a.model) ? chatClaude(a) : chatOpenCode(a));

export async function listModels(): Promise<ModelInfo[]> {
  const claude = config.claudeKey ? CLAUDE_MODELS : [];
  if (!config.key) return claude;
  try { return [...(await listOpenCode()).filter((m) => !isClaude(m.id)), ...claude]; }
  catch (e) { if (claude.length) return claude; throw e; } // OpenCode being down does not stop Claude
}

export async function checkKey(provider: "opencode" | "claude"): Promise<unknown> {
  if (provider === "opencode") return checkOpenCode();
  await checkClaude();
  return { usage: null };
}

// Returns a message when the model cannot be used.
export async function modelProblem(model: string): Promise<string | null> {
  if (!hasKey()) throw new ModelError(NO_KEY);
  return (await listModels()).some((m) => m.id === model) ? null : `The model "${model}" is not available. Pick another in Settings.`;
}
