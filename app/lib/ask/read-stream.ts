// Runs in the browser. Reads an answer line by line and says in plain words how it ended.
export interface Line { text?: string; left?: number; step?: string; end?: string; problem?: string; saved?: unknown }
export interface Result { answer: string; problem: string; stopped: boolean }

export async function readAnswer(url: string, body: object, signal: AbortSignal, onLine: (line: Line, answer: string) => void): Promise<Result> {
  let answer = "", problem = "", end = "";
  try {
    const reply = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
    if (!reply.headers.get("content-type")?.includes("ndjson") || !reply.body) {
      return { answer, stopped: false, problem: (await reply.json().catch(() => null))?.message ?? "You may be signed out. Reload the page, then try again." };
    }
    const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop()!;
      for (const l of lines) {
        const line = JSON.parse(l) as Line;
        if (line.text) answer += line.text;
        if (line.problem) problem = line.problem;
        if (line.end) end = line.end;
        onLine(line, answer);
      }
    }
    if (end === "declined") return { answer: "", stopped: false, problem: "Claude could not answer that. Try different words." };
    if (end === "cut") problem = "The answer was cut short. Ask for a smaller part.";
    else if (!problem && (!end || !answer)) problem = "The answer stopped early. Try again.";
  } catch {
    if (signal.aborted) return { answer, problem: "Stopped.", stopped: true };
    problem = "Control could not be reached. Check your connection, then try again.";
  }
  return { answer, problem, stopped: false };
}
