import { askClaude, askProblem } from "@/lib/ask/claude";
import { askConfig } from "@/lib/ask/config";
import { parseQuestion } from "@/lib/ask/question";
import { askData, takeQuestion } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { agencyContextFor } from "@/lib/research/load";

const no = (status: number, message: string) => Response.json({ message }, { status });

// Sends one JSON object per line: {text}, then {end} or {problem}.
export async function POST(request: Request) {
  // Other websites cannot send JSON here without the browser asking first, and Control never agrees.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return no(415, "That request was not understood.");
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return no(401, "You are signed out. Sign in, then try again.");
  const config = askConfig();
  if (!config) return no(503, "No Claude key is set up yet.");
  const question = parseQuestion(await request.json().catch(() => null));
  if (!question) return no(400, "That question is too long or empty. Shorten it and try again.");
  const data = await askData(userId, question.clientId);
  if (!data) return no(404, "That client was not found. Choose another.");
  const turn = await takeQuestion(userId, context.orgId, config.dailyLimit);
  if (!turn.ok) return no(429, `You have used all ${config.dailyLimit} questions for now. More become available as the last 24 hours pass.`);

  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  const line = (value: object) => new TextEncoder().encode(`${JSON.stringify(value)}\n`);
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      try {
        out.enqueue(line({ left: turn.left }));
        for await (const event of askClaude(config, data, question.turns, stop.signal)) out.enqueue(line(event));
      } catch (error) {
        if (!stop.signal.aborted) {
          console.error("ask claude failed:", error instanceof Error ? `${error.name} ${(error as { status?: number }).status ?? ""}` : "unknown");
          out.enqueue(line({ problem: askProblem(error) }));
        }
      }
      try { out.close(); } catch { /* the reader already left */ }
    },
    cancel() { stop.abort(); },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
