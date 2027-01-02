import { askProblem } from "./claude";

export const refuse = (status: number, message: string) => Response.json({ message }, { status });

// Other websites cannot send JSON here without the browser asking first, and Control never agrees.
export const isJson = (request: Request) => request.headers.get("content-type")?.startsWith("application/json") ?? false;

// Sends one JSON object per line while `work` runs. Stopping or leaving the page stops Claude too.
export function streamLines(request: Request, work: (send: (line: object) => void, signal: AbortSignal) => Promise<void>): Response {
  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (line: object) => { if (!stop.signal.aborted) out.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`)); };
      try {
        await work(send, stop.signal);
      } catch (error) {
        if (!stop.signal.aborted) {
          console.error("claude failed:", error instanceof Error ? `${error.name} ${(error as { status?: number }).status ?? ""}` : "unknown");
          send({ problem: askProblem(error) });
        }
      }
      try { out.close(); } catch { /* the reader already left */ }
    },
    cancel() { stop.abort(); },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
