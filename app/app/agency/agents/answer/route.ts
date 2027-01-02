import { z } from "zod";
import { briefFor } from "@/lib/agents/briefs";
import { memory, saveExchange, type Ending } from "@/lib/agents/chats";
import { enabledCapabilities } from "@/lib/agents/store";
import { findMember, LEAD } from "@/lib/agents/team";
import { askClaude } from "@/lib/ask/claude";
import { askConfig } from "@/lib/ask/config";
import { MAX_QUESTION } from "@/lib/ask/question";
import { isJson, refuse, streamLines } from "@/lib/ask/respond";
import { askData, takeQuestion } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { getBusiness } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

const Body = z.object({ agent: z.string().max(60), question: z.string().trim().min(1).max(MAX_QUESTION) });

// One message to one agent. What they remember comes from the database, not from the browser.
export async function POST(request: Request) {
  if (!isJson(request)) return refuse(415, "That request was not understood.");
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return refuse(401, "You are signed out. Sign in, then try again.");
  const config = askConfig();
  if (!config) return refuse(503, "No Claude key is set up yet.");
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, "That message is too long or empty. Shorten it and try again.");
  const { question } = parsed.data;
  const member = findMember(parsed.data.agent);
  if (!member) return refuse(404, "That agent was not found.");
  const enabled = await enabledCapabilities(userId);
  if (member.id !== LEAD && !enabled.has(member.id)) return refuse(409, `${member.name} is switched off. Switch ${member.name} on first.`);
  const business = await getBusiness(userId);
  const clientId = business?.id ?? null;
  const [data, before] = await Promise.all([askData(userId, business), memory(userId, member.id, clientId)]);
  if (!data) return refuse(404, "Your business was not found. Reload the page.");
  const turn = await takeQuestion(userId, context.orgId, config.dailyLimit);
  if (!turn.ok) return refuse(429, `You have used all ${config.dailyLimit} questions for now. More become available as the last 24 hours pass.`);

  return streamLines(request, async (send, signal) => {
    const started = Date.now();
    let answer = "", ending: Ending | "declined" = "stopped";
    send({ left: turn.left, step: "thinking" });
    try {
      for await (const event of askClaude(config, data, [...before, { role: "user", content: question }], signal, briefFor(member, enabled), "medium")) {
        if ("text" in event) { answer += event.text; send(event); } else ending = event.end;
      }
    } finally {
      // Kept even when stopped part way, so the chat on screen and the saved one match.
      if (answer.trim() && ending !== "declined") {
        send({ saved: await saveExchange(userId, context.orgId, { agent: member.id, clientId, question, answer, ending, tookMs: Date.now() - started }) });
      }
    }
    send({ end: ending });
  });
}
