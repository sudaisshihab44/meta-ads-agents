import { z } from "zod";

export const MAX_QUESTION = 4000;
export interface Turn { role: "user" | "assistant"; content: string }

const Body = z.object({
  clientId: z.guid().nullable(),
  turns: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(30_000) })).min(1).max(12),
}).refine(({ turns }) => turns[0]?.role === "user" && turns.at(-1)?.role === "user" && turns.every((t) => t.role === "assistant" || t.content.length <= MAX_QUESTION));

export function parseQuestion(body: unknown): { clientId: string | null; turns: Turn[] } | null {
  const parsed = Body.safeParse(body);
  return parsed.success ? parsed.data : null;
}

// The newest turns that fit, always starting with a question.
export function recentTurns(turns: Turn[]): Turn[] {
  const last = turns.slice(-11);
  return last.slice(last.findIndex((t) => t.role === "user"));
}
