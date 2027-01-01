// A pretend OpenCode for tests only. The app never uses it unless OPENCODE_BASE_URL points here.
// The model name chooses how it behaves. Every answer is marked TEST so it cannot pass as real.
import http from "node:http";
import { CHECKS } from "../src/vendor.ts";

const MODELS = ["ok", "slow", "limit", "badjson", "badonce", "cut", "drop", "toolong"];
export const seen: { session: string; agent: string; auth: string; body: any }[] = [];

function reply(prompt: string, model: string, attempt: number): string {
  if (model === "badjson" || (model === "badonce" && attempt === 1)) return prompt.includes("JSON object only") ? "{ not json" : "TEST text";
  if (prompt.includes('"checks":[')) {
    const ids = CHECKS.filter((c) => prompt.includes(`- ${c.id} (`));
    return JSON.stringify({ checks: ids.map((c, i) => ({ id: c.id, result: ["PASS", "FAIL", "N/A", "WARNING"][i % 4], evidence: "TEST evidence", fix: i % 2 ? "TEST fix" : "" })) });
  }
  if (prompt.includes('"ads":[')) {
    const n = (prompt.match(/<data name="ad \d+">/g) ?? []).length;
    return JSON.stringify({ ads: Array.from({ length: n }, (_, i) => ({ n: i + 1, hook: i % 2 ? "offer" : "question", offer: "TEST", pain_point: "TEST", fit: i % 5, fit_reason: "TEST reason" })) });
  }
  if (prompt.includes('"concepts":[')) {
    const head = model === "toolong" ? "TEST headline that is clearly far longer than forty characters" : "TEST headline";
    return JSON.stringify({ concepts: ["One", "Two"].map((name) => ({ name: `TEST concept ${name}`, framework: "PAS", primary: ["TEST primary text"], reels: ["TEST reels"], headlines: [head, "TEST two"], descriptions: ["TEST description"], cta: "Shop Now" })) });
  }
  return "## TEST report\n\nThis is a **test answer**, not advice.\n\n1. First point\n2. Second point\n\n| Item | Value |\n|---|---|\n| A | 1 |";
}

// The same pretend answers in Claude's own format.
async function claude(q: http.IncomingMessage, r: http.ServerResponse) {
  const fail = (status: number, type: string) => { r.writeHead(status, { "content-type": "application/json", "x-should-retry": "false" }).end(JSON.stringify({ type: "error", error: { type, message: `TEST ${type}` } })); };
  if (q.headers.authorization !== "Bearer test-claude") return fail(401, "authentication_error");
  if (q.url!.startsWith("/v1/models")) { r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data: [], has_more: false, first_id: null, last_id: null })); return; }
  let raw = ""; for await (const c of q) raw += c;
  const body = JSON.parse(raw);
  seen.push({ session: "claude-".padEnd(40, "0"), agent: "ad-desk/1.0", auth: "", body });
  const first = body.messages[0].content as string;
  if (first.includes("TEST-LIMIT")) return fail(429, "rate_limit_error");
  const text = reply(first, "ok", 1), stop = first.includes("TEST-REFUSE") ? "refusal" : first.includes("TEST-CUT") ? "max_tokens" : "end_turn";
  r.writeHead(200, { "content-type": "text/event-stream" });
  const send = (type: string, o: object) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
  send("message_start", { message: { id: "msg_test", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } } });
  send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  for (let i = 0; i < text.length; i += 60) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: text.slice(i, i + 60) } });
  send("content_block_stop", { index: 0 });
  send("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 50 } });
  send("message_stop", {}); r.end();
}

export function startFake(port = 0): Promise<http.Server> {
  const server = http.createServer(async (q, r) => {
    if (q.headers["anthropic-version"]) return claude(q, r);
    const json = (status: number, body: unknown) => { r.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body)); };
    if (q.url === "/v1/models") return json(200, { data: [...MODELS.map((id) => ({ id, name: `Test ${id}`, type: "chat", api: { "chat-completions": {} }, capabilities: { structured_output: true } })), { id: "trains", type: "chat", api: { "chat-completions": {} }, capabilities: { structured_output: true }, go: { training: true } }] });
    const auth = q.headers.authorization ?? "";
    if (auth !== "Bearer test-key") return json(401, { error: { message: "Unauthorized" } });
    if (q.url === "/v1/usage") return json(200, { usage: { rolling: { status: "ok", percent: 12 }, weekly: { status: "ok", percent: 5 }, monthly: { status: "ok", percent: 3 } } });
    let raw = ""; for await (const c of q) raw += c;
    const body = JSON.parse(raw);
    seen.push({ session: String(q.headers["x-opencode-session"]), agent: String(q.headers["user-agent"]), auth, body });
    if (body.model === "limit") return json(429, { error: { message: "TEST limit" } });
    const users = body.messages.filter((m: any) => m.role === "user");
    const text = reply(users[0].content, body.model, users.length);
    r.writeHead(200, { "content-type": "text/event-stream" });
    const send = (o: unknown) => r.write(`data: ${JSON.stringify(o)}\n\n`);
    for (let i = 0; i < text.length; i += 40) {
      if (r.destroyed) return;
      send({ choices: [{ delta: { content: text.slice(i, i + 40) } }] });
      if (body.model === "drop") return r.end();
      await new Promise((ok) => setTimeout(ok, body.model === "slow" ? 1500 : 5));
    }
    send({ choices: [{ delta: {}, finish_reason: body.model === "cut" ? "length" : "stop" }] });
    send({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 50 } });
    r.end("data: [DONE]\n\n");
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

if (import.meta.main) { await startFake(8799); console.log("Pretend OpenCode on 8799"); }
