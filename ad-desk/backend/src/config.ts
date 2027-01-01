import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const env = (name: string) => process.env[name]?.trim() || undefined;

const plan = env("OPENCODE_PLAN") === "zen" ? "zen" : "go";
// Overridden only by tests, which run a pretend OpenCode on this computer.
const base = env("OPENCODE_BASE_URL") ?? (plan === "go" ? "https://opencode.ai/inference/go" : "https://opencode.ai/inference");
const key = env("OPENCODE_API_KEY"), claudeKey = env("ANTHROPIC_API_KEY");
const first = key ? "glm-5.3" : claudeKey ? "claude-opus-5-6" : "glm-5.3";

export const config = {
  key, claudeKey, plan,
  model: env("DEFAULT_MODEL") ?? env("OPENCODE_MODEL") ?? first,
  checkModel: env("CHECK_MODEL") ?? env("OPENCODE_CHECK_MODEL") ?? first,
  chatUrl: `${base}/openai/v1/chat/completions`,
  modelsUrl: `${base}/v1/models`,
  usageUrl: plan === "go" ? `${base}/v1/usage` : null,
  claudeUrl: env("CLAUDE_TEST_URL") ?? "https://api.anthropic.com", // overridden only by tests
  port: Number(env("PORT") ?? 8787),
  host: env("HOST") ?? "127.0.0.1",
  publicUrl: env("PUBLIC_URL"), // the https address the team uses, when there is one
  dbFile: env("DB_FILE") ?? path.join(ROOT, "data", "ad-desk.db"),
  vendorDir: path.join(ROOT, "vendor", "meta-ads"),
  webDir: path.resolve(ROOT, "..", "frontend", "dist"),
};
