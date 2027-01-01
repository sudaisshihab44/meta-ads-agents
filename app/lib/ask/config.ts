// Server only. Which service answers on the Ask Claude page, and how much it may be used.
export interface AskConfig { key: string; service: "anthropic" | "zen"; baseURL: string; model: string; dailyLimit: number }

const HOSTS = { anthropic: "https://api.anthropic.com", zen: "https://opencode.ai/inference/anthropic" };

export function askConfig(env: Record<string, string | undefined> = process.env): AskConfig | null {
  const anthropic = env.ANTHROPIC_API_KEY?.trim();
  const zen = env.OPENCODE_ZEN_API_KEY?.trim();
  const key = anthropic || zen;
  if (!key) return null;
  const service = anthropic ? "anthropic" : "zen";
  // A pretend Claude may be used for testing, but only one running on this computer.
  const test = env.ASK_TEST_URL;
  const baseURL = test && new URL(test).hostname === "127.0.0.1" ? new URL(test).origin : HOSTS[service];
  const limit = Number(env.ASK_DAILY_LIMIT);
  return { key, service, baseURL, model: env.CLAUDE_MODEL?.trim() || "claude-opus-5-6", dailyLimit: Number.isInteger(limit) && limit > 0 ? limit : 30 };
}
